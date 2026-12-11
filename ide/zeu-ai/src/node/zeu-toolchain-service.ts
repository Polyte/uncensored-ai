import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { injectable } from '@theia/core/shared/inversify';
import { ZeuToolchainInfo, ZeuToolchainService as ZeuToolchainServiceContract } from '../common/index.js';

const execFileAsync = promisify(execFile);

const TOOLCHAINS: Array<Omit<ZeuToolchainInfo, 'available' | 'version'> & { args: string[] }> = [
    { id: 'node', name: 'Node.js', category: 'language', executable: 'node', args: ['--version'] },
    { id: 'npm', name: 'npm', category: 'package-manager', executable: 'npm', args: ['--version'] },
    { id: 'pnpm', name: 'pnpm', category: 'package-manager', executable: 'pnpm', args: ['--version'] },
    { id: 'yarn', name: 'Yarn', category: 'package-manager', executable: 'yarn', args: ['--version'] },
    { id: 'python', name: 'Python', category: 'language', executable: 'python3', args: ['--version'] },
    { id: 'pip', name: 'pip', category: 'package-manager', executable: 'pip3', args: ['--version'] },
    { id: 'dotnet', name: '.NET SDK', category: 'framework', executable: 'dotnet', args: ['--version'] },
    { id: 'flutter', name: 'Flutter', category: 'framework', executable: 'flutter', args: ['--version'] },
    { id: 'dart', name: 'Dart', category: 'language', executable: 'dart', args: ['--version'] },
    { id: 'go', name: 'Go', category: 'language', executable: 'go', args: ['version'] },
    { id: 'rust', name: 'Rust', category: 'language', executable: 'rustc', args: ['--version'] },
    { id: 'cargo', name: 'Cargo', category: 'package-manager', executable: 'cargo', args: ['--version'] },
    { id: 'java', name: 'Java', category: 'language', executable: 'java', args: ['-version'] },
    { id: 'javac', name: 'Java compiler', category: 'build-tool', executable: 'javac', args: ['-version'] },
    { id: 'php', name: 'PHP', category: 'language', executable: 'php', args: ['--version'] },
    { id: 'composer', name: 'Composer', category: 'package-manager', executable: 'composer', args: ['--version'] },
    { id: 'gcc', name: 'GCC', category: 'build-tool', executable: 'gcc', args: ['--version'] },
    { id: 'gpp', name: 'G++', category: 'build-tool', executable: 'g++', args: ['--version'] },
    { id: 'clang', name: 'Clang', category: 'build-tool', executable: 'clang', args: ['--version'] },
    { id: 'cmake', name: 'CMake', category: 'build-tool', executable: 'cmake', args: ['--version'] },
    { id: 'bash', name: 'Bash', category: 'shell', executable: 'bash', args: ['--version'] },
    { id: 'zsh', name: 'Zsh', category: 'shell', executable: 'zsh', args: ['--version'] },
    { id: 'fish', name: 'Fish', category: 'shell', executable: 'fish', args: ['--version'] },
    { id: 'powershell', name: 'PowerShell', category: 'shell', executable: 'pwsh', args: ['--version'] },
];

@injectable()
export class ZeuToolchainServiceImpl implements ZeuToolchainServiceContract {
    async detect(): Promise<ZeuToolchainInfo[]> {
        return Promise.all(TOOLCHAINS.map(async ({ args, ...toolchain }) => {
            try {
                const { stdout, stderr } = await execFileAsync(toolchain.executable, args, {
                    timeout: 5000,
                    maxBuffer: 16 * 1024,
                    windowsHide: true,
                });
                const version = firstLine(stdout || stderr);
                return { ...toolchain, available: true, version };
            } catch (error) {
                const code = (error as NodeJS.ErrnoException).code;
                const detail = code === 'ENOENT' ? 'Not found on PATH' : 'Could not read version';
                return { ...toolchain, available: false, version: detail };
            }
        }));
    }
}

function firstLine(value: string): string {
    return value.split(/\r?\n/, 1)[0]?.trim().slice(0, 180) || 'Available (version not reported)';
}
