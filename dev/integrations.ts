import { defineIntegrations } from '@dsfiguer/payload-integration-manager'

export const integrations = defineIntegrations({
  stripe: {
    description: 'Payments.',
    fields: {
      accountId: { label: 'Account ID' },
      secretKey: { label: 'Secret key', required: true, variable: 'STRIPE_SECRET_KEY' },
      webhookSecret: { label: 'Webhook secret', variable: 'STRIPE_WEBHOOK_SECRET' },
    },
    label: 'Stripe',
  },
  mailchimp: {
    description: 'Newsletter signup.',
    fields: {
      apiKey: { label: 'API key', required: true, variable: 'MAILCHIMP_API_KEY' },
      serverPrefix: { label: 'Server prefix' },
    },
    label: 'Mailchimp',
  },
})
