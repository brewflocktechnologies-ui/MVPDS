import type { Metadata } from 'next';
import { Card } from '@ds/react';
import { ModePicker } from './mode-picker';

export const metadata: Metadata = { title: 'Settings · Canonical DS Dashboard' };

export default function SettingsPage() {
  return (
    <>
      <h1 className="text-700 leading-600">Settings</h1>
      <Card title="Appearance" subtitle="Colour mode for this browser" className="max-w-120">
        <ModePicker />
      </Card>
    </>
  );
}
