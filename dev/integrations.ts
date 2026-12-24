import { defineIntegrations } from '@dsfiguer/payload-integration-manager'

export const integrations = defineIntegrations({
  stripe: {
    description: 'Payments.',
    fields: {
      accountId: { label: 'Account ID' },
      secretKey: {
        documentation: {
          notes: `
            1. Log in to the [Stripe dashboard](https://dashboard.stripe.com/apikeys) as the site's owner.
            2. Under **Standard keys**, find the row named "Secret key".
            3. Copy the key. It starts with \`sk_live_\`, or \`sk_test_\` for a test account.
          `,
          url: 'https://docs.stripe.com/keys',
          writtenOn: '2026-12-23',
        },
        label: 'Secret key',
        required: true,
        variable: 'STRIPE_SECRET_KEY',
      },
      webhookSecret: {
        documentation: { url: 'https://docs.stripe.com/webhooks' },
        label: 'Webhook secret',
        variable: 'STRIPE_WEBHOOK_SECRET',
      },
    },
    label: 'Stripe',
  },
  mailchimp: {
    description: 'Newsletter signup.',
    fields: {
      apiKey: { label: 'API key', required: true, variable: 'MAILCHIMP_API_KEY' },
      serverPrefix: {
        documentation: {
          notes: 'The part after the dash at the end of the API key, such as `us19`.',
          writtenOn: '2026-12-23',
        },
        label: 'Server prefix',
      },
    },
    label: 'Mailchimp',
  },
})
