export const refreshSite = async (): Promise<void> => {
  try {
    const { after } = await import('next/server.js')
    const { revalidatePath } = await import('next/cache.js')
    after(() => {
      try {
        revalidatePath('/', 'layout')
      } catch {
        // Next refuses this while it prerenders a page, for example when `onInit` seeds a snippet
        // during `next build`. That build already reads the new snippet.
      }
    })
  } catch {
    // Scripts and jobs save outside a Next request, where `after` throws, and `next` is an optional
    // peer that may not be installed. Neither has a page to rebuild now, so the save goes on.
  }
}
