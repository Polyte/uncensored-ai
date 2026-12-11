import { CommandContribution, CommandRegistry, MenuContribution, MenuModelRegistry, MessageService } from '@theia/core';
import { CommonMenus } from '@theia/core/lib/browser/common-menus.js';
import { inject, injectable } from '@theia/core/shared/inversify';
import { ZeuToolchainInfo, ZeuToolchainService } from '../common/index.js';

export const CHECK_TOOLCHAINS_COMMAND = {
    id: 'zeu.checkDevelopmentToolchains',
    label: 'Check Installed Development Toolchains',
};

@injectable()
export class ZeuToolchainCommand implements CommandContribution, MenuContribution {
    @inject(ZeuToolchainService)
    protected readonly toolchainService!: ZeuToolchainService;

    @inject(MessageService)
    protected readonly messageService!: MessageService;

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(CHECK_TOOLCHAINS_COMMAND, {
            execute: async () => {
                try {
                    const toolchains = await this.toolchainService.detect();
                    await this.messageService.info(formatToolchains(toolchains), { timeout: 0 });
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    await this.messageService.error(`Could not check development toolchains: ${message}`);
                }
            },
        });
    }

    registerMenus(menus: MenuModelRegistry): void {
        menus.registerMenuAction(CommonMenus.HELP, {
            commandId: CHECK_TOOLCHAINS_COMMAND.id,
            label: CHECK_TOOLCHAINS_COMMAND.label,
        });
    }
}

function formatToolchains(toolchains: ZeuToolchainInfo[]): string {
    const found = toolchains.filter(toolchain => toolchain.available);
    const missing = toolchains.filter(toolchain => !toolchain.available);
    const lines = [`Development tools detected: ${found.length}/${toolchains.length}`];
    if (found.length) {
        lines.push('', 'Available:');
        lines.push(...found.map(toolchain => `✓ ${toolchain.name} — ${toolchain.version}`));
    }
    if (missing.length) {
        lines.push('', 'Not found:');
        lines.push(...missing.map(toolchain => `○ ${toolchain.name}`));
    }
    lines.push('', 'This checks command availability and version output. It does not verify language servers, debug adapters, or editor extensions.');
    return lines.join('\n');
}
