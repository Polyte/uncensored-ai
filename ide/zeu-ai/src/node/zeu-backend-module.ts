// Backend module for the Zeu AI extension: registers the OpenAI-compatible language model provider
// and the Zeu live-web / MultiOn backend services.

import { ContainerModule } from '@theia/core/shared/inversify';
import { bindContributionProvider, ConnectionHandler, RpcConnectionHandler } from '@theia/core';
import { ConnectionContainerModule } from '@theia/core/lib/node/messaging/connection-container-module.js';
import { LanguageModel, LanguageModelProvider } from '@theia/ai-core';
import { ZeuToolchainService, ZEU_TOOLCHAIN_SERVICE_PATH } from '../common/index.js';
import { ZeuOpenAiCompatibleLanguageModel } from './zeu-language-model.js';
import { ZeuWebService } from './zeu-web-service.js';
import { ZeuMultiOnService } from './zeu-multion-service.js';
import { ZeuToolchainServiceImpl } from './zeu-toolchain-service.js';

const toolchainConnectionModule = ConnectionContainerModule.create(({ bind, bindBackendService }) => {
    bind(ZeuToolchainServiceImpl).toSelf().inSingletonScope();
    bind(ZeuToolchainService).toService(ZeuToolchainServiceImpl);
    bindBackendService(ZEU_TOOLCHAIN_SERVICE_PATH, ZeuToolchainService);
});

export default new ContainerModule(bind => {
    bind(ConnectionContainerModule).toConstantValue(toolchainConnectionModule);
    bindContributionProvider(bind, LanguageModelProvider);
    bind(LanguageModelProvider).toConstantValue(() => createZeuLanguageModelProvider());

    bind(ZeuWebService).to(ZeuWebService).inSingletonScope();
    bind(ZeuMultiOnService).to(ZeuMultiOnService).inSingletonScope();
});

function createZeuLanguageModelProvider(): () => Promise<LanguageModel[]> {
    return async () => {
        const models: LanguageModel[] = [];
        const model = new ZeuOpenAiCompatibleLanguageModel();
        if (model.status.status === 'ready') {
            models.push(model);
        }
        return models;
    };
}
