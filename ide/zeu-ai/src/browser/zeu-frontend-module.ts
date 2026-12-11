import { CommandContribution, MenuContribution, bindRootContributionProvider } from '@theia/core';
import { ContainerModule } from '@theia/core/shared/inversify';
import { RemoteConnectionProvider } from '@theia/core/lib/browser';
import { Agent } from '@theia/ai-core';
import { ZeuToolchainService, ZEU_TOOLCHAIN_SERVICE_PATH } from '../common/index.js';
import { ZeuAgent } from '../node/zeu-agent.js';
import { ZeuToolchainCommand } from './zeu-toolchain-command.js';

export default new ContainerModule(bind => {
    bindRootContributionProvider(bind, Agent);
    bind(ZeuToolchainService).toDynamicValue(ctx => {
        const provider = ctx.container.get(RemoteConnectionProvider) as { createProxy<T>(path: string): T };
        return provider.createProxy<ZeuToolchainService>(ZEU_TOOLCHAIN_SERVICE_PATH);
    }).inSingletonScope();
    bind(ZeuAgent).toSelf().inSingletonScope();
    bind(Agent).toService(ZeuAgent);
    bind(ZeuToolchainCommand).toSelf().inSingletonScope();
    bind(CommandContribution).toService(ZeuToolchainCommand);
    bind(MenuContribution).toService(ZeuToolchainCommand);
});
