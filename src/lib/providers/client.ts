import { createOpenAI }     from '@ai-sdk/openai'
import { createAnthropic }  from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createMistral }    from '@ai-sdk/mistral'
import { createGroq }       from '@ai-sdk/groq'
import { createXai }        from '@ai-sdk/xai'
import { createDeepSeek }   from '@ai-sdk/deepseek'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { createOllama }     from 'ollama-ai-provider-v2'
import type { LanguageModel } from 'ai'
import type { ProviderId } from './registry'

export interface ProviderConfig {
  apiKey?: string
  baseUrl?: string
  modelId: string
}

/**
 * Build an AI SDK language model instance for the given provider/model.
 * Throws if the provider needs a key but none is provided.
 */
export function createLanguageModel(
  providerId: ProviderId,
  config: ProviderConfig
): LanguageModel {
  const { apiKey, baseUrl, modelId } = config

  switch (providerId) {
    case 'openai': {
      const client = createOpenAI({ apiKey, baseURL: baseUrl })
      return client(modelId)
    }
    case 'anthropic': {
      const client = createAnthropic({ apiKey })
      return client(modelId)
    }
    case 'google': {
      const client = createGoogleGenerativeAI({ apiKey })
      return client(modelId)
    }
    case 'mistral': {
      const client = createMistral({ apiKey })
      return client(modelId)
    }
    case 'groq': {
      const client = createGroq({ apiKey })
      return client(modelId)
    }
    case 'xai': {
      const client = createXai({ apiKey })
      return client(modelId)
    }
    case 'deepseek': {
      const client = createDeepSeek({ apiKey })
      return client(modelId)
    }
    case 'openrouter': {
      const client = createOpenRouter({ apiKey })
      return client(modelId)
    }
    case 'ollama': {
      const client = createOllama({ baseURL: baseUrl })
      return client(modelId)
    }
    case 'lmstudio': {
      // LM Studio exposes an OpenAI-compatible server (default :1234/v1).
      // The OpenAI SDK requires an apiKey string but LM Studio ignores it.
      const client = createOpenAI({
        apiKey: apiKey || 'lm-studio',
        baseURL: baseUrl || 'http://localhost:1234/v1',
      })
      return client(modelId)
    }
    default:
      throw new Error(`Unknown provider: ${providerId}`)
  }
}
