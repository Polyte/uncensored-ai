import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseFrontmatter, discoverSkills, skillIndexText, makeSkillTools } from './skills.mjs';

function tmp(t, prefix) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    return dir;
}

function writeSkill(root, name, { description = 'A test skill.', body = 'Do the thing.', files = {} } = {}) {
    const dir = path.join(root, name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`);
    for (const [rel, content] of Object.entries(files)) {
        const file = path.join(dir, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    }
    return dir;
}

test('parseFrontmatter handles plain, folded and missing frontmatter', () => {
    assert.deepEqual(parseFrontmatter('---\nname: foo\ndescription: bar\n---\nbody'), { name: 'foo', description: 'bar' });
    const folded = parseFrontmatter('---\nname: foo\ndescription: >-\n  line one\n  line two\nmetadata:\n  version: "1"\n---\n');
    assert.equal(folded.name, 'foo');
    assert.equal(folded.description, 'line one line two');
    assert.deepEqual(parseFrontmatter('no frontmatter here'), {});
    assert.deepEqual(parseFrontmatter('---\nname: x\n'), {});
});

test('discoverSkills scans global/project/host roots, follows symlinks, dedupes by name', (t) => {
    const home = tmp(t, 'zeu-skills-home-');
    const ws = tmp(t, 'zeu-skills-ws-');
    const globalRoot = path.join(home, '.zeu-cli', 'skills');
    const hostRoot = path.join(home, '.qwen', 'skills');
    const projectRoot = path.join(ws, 'skills');
    fs.mkdirSync(globalRoot, { recursive: true });
    fs.mkdirSync(hostRoot, { recursive: true });

    const realDir = writeSkill(path.join(home, 'store'), 'linked', { description: 'via symlink' });
    fs.symlinkSync(realDir, path.join(globalRoot, 'linked'));
    writeSkill(globalRoot, 'global-only', { description: 'global' });
    writeSkill(hostRoot, 'host-only', { description: 'host' });
    writeSkill(projectRoot, 'global-only', { description: 'project override' });

    const skills = discoverSkills({ workspaceRoot: ws, home });
    const names = skills.map((s) => s.name);
    assert.deepEqual(names, ['global-only', 'host-only', 'linked']);
    const overridden = skills.find((s) => s.name === 'global-only');
    assert.equal(overridden.description, 'project override');
    assert.equal(skills.find((s) => s.name === 'linked').description, 'via symlink');
});

test('skillIndexText lists names and truncates long descriptions', () => {
    assert.equal(skillIndexText([]), 'No skills installed.');
    const long = 'x'.repeat(300);
    const text = skillIndexText([{ name: 'a', description: long }, { name: 'b', description: '' }]);
    assert.match(text, /^- a: x{200}…$/mu);
    assert.match(text, /^- b$/mu);
});

test('makeSkillTools list/use, bundled file read, traversal and symlink escape refused', async (t) => {
    const home = tmp(t, 'zeu-skills-tools-');
    const ws = tmp(t, 'zeu-skills-tools-ws-');
    const root = path.join(home, '.zeu-cli', 'skills');
    writeSkill(root, 'demo', { description: 'demo skill', body: 'Follow these steps.', files: { 'reference/guide.md': 'GUIDE CONTENT' } });
    const outside = tmp(t, 'zeu-skills-outside-');
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
    fs.symlinkSync(outside, path.join(root, 'demo', 'link-out'));

    const tools = makeSkillTools({ workspaceRoot: ws, home });
    assert.ok(tools.names.has('list_skills'));
    assert.ok(tools.names.has('use_skill'));
    assert.match(await tools.executeTool('list_skills', {}), /demo: demo skill/u);

    const used = await tools.executeTool('use_skill', { name: 'demo' });
    assert.match(used, /Follow these steps\./u);
    assert.match(used, /reference\/guide\.md/u);

    const file = await tools.executeTool('use_skill', { name: 'demo', file: 'reference/guide.md' });
    assert.match(file, /GUIDE CONTENT/u);

    assert.match(await tools.executeTool('use_skill', { name: 'demo', file: '../../../etc/passwd' }), /inside the skill directory/u);
    assert.match(await tools.executeTool('use_skill', { name: 'demo', file: 'link-out/secret.txt' }), /symlink escapes/u);
    assert.match(await tools.executeTool('use_skill', { name: 'ghost' }), /Unknown skill/u);
    assert.match(await tools.executeTool('use_skill', {}), /Missing skill name/u);
    assert.match(await tools.executeTool('bogus_tool', {}), /Unknown skill tool/u);
});

test('makeSkillTools reports no skills when roots are empty', async (t) => {
    const home = tmp(t, 'zeu-skills-empty-');
    const ws = tmp(t, 'zeu-skills-empty-ws-');
    const tools = makeSkillTools({ workspaceRoot: ws, home });
    assert.equal(tools.skills.length, 0);
    assert.equal(await tools.executeTool('list_skills', {}), 'No skills installed.');
});
