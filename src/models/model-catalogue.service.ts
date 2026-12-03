import {
  BadRequestException,
  InternalServerErrorException,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OpenRouterService } from '../ai-service/openrouter.service.js';
import type { OpenRouterModel } from '../ai-service/openrouter.service.js';
import { AiModel } from './ai-model.entity.js';
import { TaskModelSelection } from './task-model-selection.entity.js';
import type {
  ModelCapability,
  ModelDefinition,
  ModelProviderOptions,
} from './model-definition.js';
import { MODEL_DEFINITIONS, MODEL_REPLACEMENTS } from './model-registry.js';

@Injectable()
export class ModelCatalogueService implements OnModuleInit {
  constructor(
    @InjectRepository(AiModel)
    private readonly models: Repository<AiModel>,
    private readonly openrouter: OpenRouterService,
  ) {}

  async onModuleInit() {
    await this.models.save(
      MODEL_DEFINITIONS.map((definition) =>
        Object.assign(new AiModel(), definition),
      ),
    );
    for (const replacement of MODEL_REPLACEMENTS) {
      const target = await this.models.findOneBy({
        key: replacement.replacementKey,
      });
      if (!target) {
        throw new InternalServerErrorException(
          `Replacement model "${replacement.replacementKey}" was not registered.`,
        );
      }
      await this.models.manager.transaction(async (manager) => {
        await manager
          .getRepository(TaskModelSelection)
          .update(
            { modelKey: replacement.previousKey },
            { modelKey: replacement.replacementKey },
          );
        await manager
          .getRepository(AiModel)
          .delete({ key: replacement.previousKey });
      });
    }
  }

  async list(capability?: ModelCapability, freeOnly = false) {
    const remote = (await this.openrouter.listModels())
      .map((model) => this.fromOpenRouter(model))
      .filter((model): model is ModelDefinition => model !== undefined)
      .filter(
        (model) =>
          !MODEL_DEFINITIONS.some(
            (registered) => registered.modelId === model.modelId,
          ),
      );
    if (remote.length) {
      await this.models.save(
        remote.map((definition) => Object.assign(new AiModel(), definition)),
      );
    }

    const query = this.models.createQueryBuilder('model');
    if (capability) {
      query.andWhere('JSON_CONTAINS(model.capabilities, :capability)', {
        capability: JSON.stringify(capability),
      });
    }
    if (freeOnly) query.andWhere('model.is_free = :isFree', { isFree: true });
    return query.orderBy('model.display_name', 'ASC').getMany();
  }

  async resolve(keyOrModelId: string, capability: ModelCapability) {
    const model = await this.models.findOne({
      where: [{ key: keyOrModelId }, { modelId: keyOrModelId }],
    });
    if (!model || !model.capabilities.includes(capability)) {
      throw new BadRequestException(
        `Model "${keyOrModelId}" is not registered for ${capability}. Refresh the model catalogue and choose a compatible model.`,
      );
    }
    return model;
  }

  private fromOpenRouter(model: OpenRouterModel): ModelDefinition | undefined {
    const input = model.architecture?.input_modalities ?? [];
    const output = model.architecture?.output_modalities ?? [];
    const capabilities: ModelCapability[] = [];

    if (input.includes('text') && output.includes('text'))
      capabilities.push('text');
    if (input.includes('image') && output.includes('text'))
      capabilities.push('vision');
    if (output.includes('speech')) capabilities.push('tts');
    if (!capabilities.length) return undefined;

    const provider = model.id.includes('/')
      ? model.id.slice(0, model.id.indexOf('/'))
      : 'openrouter';
    const free =
      Number(model.pricing?.prompt) === 0 &&
      Number(model.pricing?.completion) === 0;
    const providerOptions: ModelProviderOptions = {
      openrouter: {},
      ...(capabilities.includes('tts') && {
        speech: { providerSlug: provider, format: 'mp3' },
      }),
    };

    return {
      key: model.id,
      displayName: model.name ?? model.id,
      provider,
      modelId: model.id,
      capabilities,
      inputModalities: input,
      outputModalities: output,
      isFree: free,
      adapter: 'openrouter',
      providerOptions,
    };
  }
}
