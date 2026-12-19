// D-96 (#369): the Workers build bundles every import, and `resend` imports
// the optional `@react-email/render` peer for its `react:` option. This
// platform sends plain html/text only (server/contexts/notification/
// resend-gateway.ts), so the peer is never installed; this stub satisfies the
// import and fails loudly if a React template is ever passed.
export async function render(): Promise<string> {
  throw new Error('React e-mail templates are not supported (D-96).')
}
export const pretty = render
export const toPlainText = render
