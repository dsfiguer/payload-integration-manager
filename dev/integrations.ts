import { defineIntegrations } from '@dsfiguer/payload-integration-manager'

export const integrations = defineIntegrations({
  stripe: {
    description: 'Payments.',
    fields: {
      accountId: { type: 'text' },
      mode: { type: 'select', defaultValue: 'test', options: ['test', 'live'] },
      secretKey: { type: 'secret', label: 'Secret key', required: true },
      webhookSecret: { type: 'secret', label: 'Webhook secret' },
    },
    label: 'Stripe',
  },
  mailchimp: {
    description: 'Newsletter signup.',
    fields: {
      apiKey: { type: 'secret', label: 'API key' },
      doubleOptIn: { type: 'checkbox', defaultValue: true, label: 'Double opt-in' },
      serverPrefix: { type: 'text', label: 'Server prefix' },
    },
    label: 'Mailchimp',
  },
})
