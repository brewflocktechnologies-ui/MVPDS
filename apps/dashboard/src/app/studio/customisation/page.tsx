import type { Metadata } from 'next';
import { parseArtifacts, type DesignSystem } from '@ds/tokens';
import type { Tenant } from '../../../tenants';
import { presets } from '../../../server/catalog';
import { embedSettings, resolvePublished, store } from '../../../server/design-systems';
import { platformOrigin } from '../../../server/embed/config';
import { studioTenant } from '../../../server/studio-access';
import { defaultWidget, storedWidget, widgetSnippet, widgetValues } from '../../../server/studio/widget';
import { ChatWidgetEditor } from '../chat-widget-form';

export const metadata: Metadata = {
  title: 'Chat widget Customisation · Canonical DS Dashboard',
  description: "Chat widget Customisation: the embedded chat's copy, trigger, greeting and features, and its snippet.",
};

/** The tenant's published design system (the built-in default until its first publish): what the embed renders. */
async function publishedSystem(tenant: Tenant): Promise<DesignSystem> {
  const { systemId, version } = await resolvePublished(tenant.systemId);
  const artifacts = await store.getVersion(systemId, version).catch(() => undefined);
  return artifacts ? parseArtifacts(artifacts) : presets.find((p) => p.manifest.id === 'default')!;
}

/** The chat widget's settings, beside the Studio (one widget per tenant, for all its design systems). */
export default async function CustomisationPage() {
  // The Studio layout checks too, but a page must never rely on its layout for access control.
  const tenant = await studioTenant();
  const origin = platformOrigin(process.env);
  const [settings, system] = await Promise.all([embedSettings.get(tenant), publishedSystem(tenant)]);
  const widget = storedWidget(settings.widget);

  return (
    <>
      {/* Lit components for the preview: an esbuild bundle (scripts/build-lit.mjs), defined in the browser only. */}
      <script type="module" src="/vendor/ds-lit.js" async />
      {/*
        Wide windows: the page is pinned below the header (as tall as the window), the heading and the
        preview stay, and only the form scrolls. Narrow ones: an ordinary page.
      */}
      <div className="flex flex-col gap-xxl lg:fixed lg:inset-x-0 lg:top-20 lg:bottom-0 lg:mx-auto lg:max-w-300 lg:px-xxl" data-testid="customisation-page">
        <div className="flex flex-col gap-xs">
          <h1 className="text-700 leading-600">Chat widget Customisation</h1>
          <p className="text-400 text-foreground-2">
            {tenant.name} on <span className="font-monospace">{tenant.host}</span>. Every setting of the old customisation form, in its old place. The widget&apos;s copy and
            features are edited here and reach your sites through the snippet (Code Snippet tab); its looks are your design system&apos;s tokens, edited in the Studio.
          </p>
        </div>
        <ChatWidgetEditor
          saved={widgetValues(widget)}
          defaults={widgetValues(defaultWidget())}
          system={system}
          snippet={widgetSnippet(origin, tenant.systemId, widget)}
        />
      </div>
    </>
  );
}
