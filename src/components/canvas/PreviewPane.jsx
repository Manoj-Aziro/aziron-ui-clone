import { useState } from 'react';
import {
  Monitor,
  Tablet,
  Smartphone,
  RefreshCw,
  ExternalLink,
  Rocket,
  Server,
  Loader2,
  Code2,
  Eye,
  Terminal,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import DashboardRenderer from './DashboardRenderer';
import CodeView from './CodeView';
import {
  PREVIEW_MODE,
  DEVICE_SIZE,
  DEVICE_DIMENSIONS,
  HOST_STATUS,
} from '@/constants/canvas-constants';

const DEVICE_ICONS = {
  [DEVICE_SIZE.DESKTOP]: Monitor,
  [DEVICE_SIZE.TABLET]: Tablet,
  [DEVICE_SIZE.MOBILE]: Smartphone,
};

function HostBadge({ status }) {
  const map = {
    [HOST_STATUS.LIVE]: { label: 'Live', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    [HOST_STATUS.BUILDING]: {
      label: 'Building…',
      cls: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    [HOST_STATUS.PROVISIONING]: {
      label: 'Provisioning…',
      cls: 'bg-blue-50 text-blue-700 border-blue-200',
    },
    [HOST_STATUS.ERROR]: { label: 'Host error', cls: 'bg-red-50 text-red-700 border-red-200' },
  };
  const meta = map[status];
  if (!meta) return null;
  return (
    <Badge variant="outline" className={meta.cls}>
      {meta.label}
    </Badge>
  );
}

export default function PreviewPane({
  spec,
  files,
  filesError,
  previewMode,
  deviceSize,
  hostStatus,
  previewUrl,
  publishedUrl,
  hosting,
  publishing,
  selectedFilePath,
  selectedFileContent,
  ideUrl,
  onPreviewMode,
  onDeviceSize,
  onHost,
  onPublish,
  onSelectFile,
}) {
  const [iframeKey, setIframeKey] = useState(0);
  const isLive = hostStatus === HOST_STATUS.LIVE && Boolean(previewUrl);
  const dims = DEVICE_DIMENSIONS[deviceSize] || DEVICE_DIMENSIONS.desktop;

  const refresh = () => setIframeKey((k) => k + 1);

  return (
    <div className="flex h-full w-full flex-col bg-muted/20">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b bg-background px-3 py-2">
        <div className="flex items-center gap-2">
          <Tabs value={previewMode} onValueChange={onPreviewMode}>
            <TabsList className="h-8">
              <TabsTrigger value={PREVIEW_MODE.PREVIEW} className="h-6 gap-1 px-2 text-xs">
                <Eye className="h-3.5 w-3.5" /> Preview
              </TabsTrigger>
              <TabsTrigger value={PREVIEW_MODE.CODE} className="h-6 gap-1 px-2 text-xs">
                <Code2 className="h-3.5 w-3.5" /> Code
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <HostBadge status={hostStatus} />
        </div>

        <div className="flex items-center gap-1">
          {previewMode === PREVIEW_MODE.PREVIEW ? (
            <div className="mr-1 flex items-center rounded-md border p-0.5">
              {Object.values(DEVICE_SIZE).map((size) => {
                const Icon = DEVICE_ICONS[size];
                return (
                  <button
                    key={size}
                    type="button"
                    title={DEVICE_DIMENSIONS[size].label}
                    onClick={() => onDeviceSize(size)}
                    className={`rounded p-1.5 ${deviceSize === size ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
          ) : null}

          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={refresh} title="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={!isLive}
            onClick={() => previewUrl && window.open(previewUrl, '_blank')}
            title="Open app in new tab"
          >
            <ExternalLink className="h-4 w-4" />
          </Button>
          {ideUrl ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => window.open(ideUrl, '_blank')}
              title="Open in IDE"
            >
              <Terminal className="h-4 w-4" />
            </Button>
          ) : null}

          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
            onClick={onHost}
            disabled={hosting}
          >
            {hosting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Server className="h-3.5 w-3.5" />
            )}
            {isLive ? 'Rebuild' : 'Host'}
          </Button>
          <Button size="sm" className="h-8 gap-1.5" onClick={onPublish} disabled={publishing}>
            {publishing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Rocket className="h-3.5 w-3.5" />
            )}
            Publish
          </Button>
        </div>
      </div>

      {publishedUrl ? (
        <div className="border-b bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
          Published at{' '}
          <a href={publishedUrl} className="font-mono underline hover:text-emerald-900">
            {publishedUrl}
          </a>
        </div>
      ) : null}

      {/* Body */}
      <div className="relative flex-1 overflow-auto">
        {previewMode === PREVIEW_MODE.CODE ? (
          <CodeView
            files={files}
            filesError={filesError}
            selectedFilePath={selectedFilePath}
            selectedFileContent={selectedFileContent}
            onSelect={onSelectFile}
          />
        ) : isLive ? (
          <div className="flex h-full w-full items-start justify-center p-4">
            <div
              className="overflow-hidden rounded-xl border bg-white shadow-sm"
              style={{
                width: dims.width,
                height: dims.height === '100%' ? '100%' : dims.height,
                maxWidth: '100%',
              }}
            >
              {/* sandbox allows scripts + forms. allow-same-origin is intentionally
                  omitted so generated JS cannot access parent window / cookies. The
                  trade-off is that API calls from the iframe must go through the
                  canvas-starter backend (Express on :8090) which is same-port, not
                  cross-origin, so they still resolve correctly. */}
              <iframe
                key={iframeKey}
                title="dashboard-preview"
                src={previewUrl}
                className="h-full w-full"
                style={{ border: 'none', minHeight: 480 }}
                sandbox="allow-scripts allow-forms allow-popups"
              />
            </div>
          </div>
        ) : (
          <div className="flex h-full w-full items-start justify-center p-4">
            <div
              className="w-full overflow-auto rounded-xl border bg-background shadow-sm"
              style={{ width: dims.width, maxWidth: '100%' }}
            >
              <DashboardRenderer spec={spec} deviceSize={deviceSize} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
