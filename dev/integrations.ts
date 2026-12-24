import { defineIntegrations } from '@dsfiguer/payload-integration-manager'

export const integrations = defineIntegrations({
  stripe: {
    description: 'Payments.',
    fields: {
      accountId: { label: 'Account ID' },
      secretKey: {
        documentation: `
          1. Open [API keys](https://dashboard.stripe.com/apikeys) in the Stripe dashboard.
          2. Under **Standard keys**, find the row named "Secret key".
          3. Copy the key. It starts with \`sk_live_\`, or \`sk_test_\` for a test account.

          Stripe shows a live key only once. If you lost it, create a new one.
        `,
        label: 'Secret key',
        required: true,
        variable: 'STRIPE_SECRET_KEY',
      },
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
