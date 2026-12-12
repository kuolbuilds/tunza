import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  MessageCircle,
  QrCode,
  Share2,
} from 'lucide-react';
import { StoreProfile } from '../../types/tunza';
import {
  getStoreDisplayPath,
  getStorePublicUrl,
} from '../../utils/storage';
import { escapeXml, sanitizeSafeImageSrc } from '../../utils/image';
import { buildQrSvgPath, generateQrMatrix, QrMatrixData } from '../../utils/qr';
import { StoreLogo } from '../common/StoreLogo';

interface QrBusinessCardProps {
  store: StoreProfile;
}

async function renderStoreCardPngBlob(
  store: StoreProfile,
  qrData: QrMatrixData,
  displayPath: string
): Promise<Blob | null> {
  const width = 880;
  const height = 480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const safeLogoUrl = sanitizeSafeImageSrc(store.logoUrl);
  const contactLine =
    store.showWhatsappPublicly === false
      ? `Browse at ${displayPath}`
      : `WhatsApp: ${store.whatsapp}`;

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 32);
  ctx.fill();

  ctx.strokeStyle = '#E5E5E5';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(2, 2, width - 4, height - 4, 30);
  ctx.stroke();

  if (safeLogoUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        if (/^https?:\/\//i.test(safeLogoUrl)) {
          el.crossOrigin = 'anonymous';
        }
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = safeLogoUrl;
      });
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(56, 56, 72, 72, 18);
      ctx.clip();
      ctx.drawImage(img, 56, 56, 72, 72);
      ctx.restore();
    } catch {
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.roundRect(56, 56, 72, 72, 18);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(store.logoText || 'TS', 92, 100);
    }
  } else {
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.roundRect(56, 56, 72, 72, 18);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(store.logoText || 'TS', 92, 100);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#737373';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(store.businessCategory || 'Store', 148, 88);
  ctx.font = '400 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(store.location, 148, 116);

  ctx.fillStyle = '#111111';
  ctx.font = '600 42px system-ui, -apple-system, sans-serif';
  ctx.fillText(store.name.slice(0, 24), 56, 204);

  ctx.fillStyle = '#737373';
  ctx.font = '400 21px system-ui, -apple-system, sans-serif';
  const desc = (store.description || '').slice(0, 62);
  ctx.fillText(desc, 56, 248);

  ctx.strokeStyle = '#E5E5E5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(56, 336);
  ctx.lineTo(540, 336);
  ctx.stroke();

  ctx.fillStyle = '#111111';
  ctx.font = '500 22px ui-monospace, Menlo, monospace';
  ctx.fillText(displayPath, 56, 382);
  ctx.fillStyle = '#737373';
  ctx.font = '400 20px ui-monospace, Menlo, monospace';
  ctx.fillText(contactLine, 56, 418);

  // Crisp integer-scaled QR code with 4-module quiet zone
  const qrFrameSize = 224;
  const qrFrameX = 596;
  const qrFrameY = 76;
  const cellSize = Math.max(3, Math.floor(204 / qrData.totalSize));
  const qrTotalPx = qrData.totalSize * cellSize;
  const qrOriginX = Math.round(qrFrameX + (qrFrameSize - qrTotalPx) / 2);
  const qrOriginY = Math.round(qrFrameY + (qrFrameSize - qrTotalPx) / 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E5E5E5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#111111';
  qrData.modules.forEach((row, r) => {
    row.forEach((filled, c) => {
      if (filled) {
        ctx.fillRect(
          qrOriginX + (c + qrData.quietZone) * cellSize,
          qrOriginY + (r + qrData.quietZone) * cellSize,
          cellSize,
          cellSize
        );
      }
    });
  });

  ctx.fillStyle = '#737373';
  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Scan to browse inventory',
    qrFrameX + qrFrameSize / 2,
    qrFrameY + qrFrameSize + 36
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export function QrBusinessCard({
  store,
}: QrBusinessCardProps) {
  const [shareTab, setShareTab] = useState<'link' | 'card'>('link');
  const [copiedLink, setCopiedLink] = useState(false);
  const [sharedNotice, setSharedNotice] = useState('');
  const [downloadingPng, setDownloadingPng] = useState(false);

  const liveUrl = getStorePublicUrl(store.handle);
  const displayPath = getStoreDisplayPath(store.handle);
  const qrData = useMemo(() => generateQrMatrix(liveUrl), [liveUrl]);
  const qrSvgPath = useMemo(() => buildQrSvgPath(qrData), [qrData]);

  const shareMessage = `Browse ${store.name} (${store.location}): ${liveUrl}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
  const emailShareUrl = `mailto:?subject=${encodeURIComponent(
    `${store.name} — Online Store`
  )}&body=${encodeURIComponent(
    `View ${store.name} inventory here:\n${liveUrl}`
  )}`;

  const showTempNotice = (msg: string) => {
    setSharedNotice(msg);
    window.setTimeout(() => setSharedNotice(''), 2200);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(liveUrl);
    } catch {
      // Clipboard fallback
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleNativeShareLink = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: store.name,
          text: `Browse ${store.name} inventory`,
          url: liveUrl,
        });
        showTempNotice('Shared');
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await handleCopyLink();
    showTempNotice('Link copied');
  };

  const handleDownloadPng = async () => {
    setDownloadingPng(true);
    try {
      const blob = await renderStoreCardPngBlob(store, qrData, displayPath);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${store.handle}-store-card.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showTempNotice('PNG downloaded');
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleShareCard = async () => {
    setDownloadingPng(true);
    try {
      const blob = await renderStoreCardPngBlob(store, qrData, displayPath);
      if (
        blob &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function'
      ) {
        const file = new File([blob], `${store.handle}-card.png`, {
          type: 'image/png',
        });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: store.name,
            text: shareMessage,
            files: [file],
          });
          showTempNotice('Card shared');
          return;
        }
      }
      await handleNativeShareLink();
    } catch {
      await handleCopyLink();
      showTempNotice('Link copied');
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleDownloadSvg = () => {
    const qrBoxX = 298;
    const qrBoxY = 38;
    const qrBoxSize = 112;
    const qrInnerSize = 104;
    const qrScale = qrInnerSize / qrData.totalSize;
    const qrInnerOffsetX = qrBoxX + (qrBoxSize - qrInnerSize) / 2;
    const qrInnerOffsetY = qrBoxY + (qrBoxSize - qrInnerSize) / 2;

    const safeLogo = escapeXml(store.logoText || 'TS');
    const safeCategory = escapeXml(store.businessCategory || 'Store');
    const safeName = escapeXml(store.name.slice(0, 24));
    const safeLocation = escapeXml(store.location);
    const safeDesc = escapeXml((store.description || '').slice(0, 52));
    const safePath = escapeXml(displayPath);
    const safeContact = escapeXml(
      store.showWhatsappPublicly === false
        ? 'Inquire via storefront'
        : store.whatsapp
    );

    const svgContent = `
<svg xmlns="http://www.w3.org/2000/svg" width="440" height="240" viewBox="0 0 440 240">
  <rect width="440" height="240" rx="16" fill="#FFFFFF" stroke="#E5E5E5" stroke-width="2"/>
  <rect x="28" y="28" width="36" height="36" rx="10" fill="#111111"/>
  <text x="46" y="51" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600">${safeLogo}</text>
  <text x="74" y="44" fill="#737373" font-family="system-ui, -apple-system, sans-serif" font-size="10" font-weight="500">${safeCategory}</text>
  <text x="74" y="58" fill="#737373" font-family="system-ui, -apple-system, sans-serif" font-size="9">${safeLocation}</text>
  <text x="28" y="102" fill="#111111" font-family="system-ui, -apple-system, sans-serif" font-size="21" font-weight="600">${safeName}</text>
  <text x="28" y="124" fill="#737373" font-family="system-ui, -apple-system, sans-serif" font-size="10.5">${safeDesc}</text>
  <line x1="28" y1="168" x2="270" y2="168" stroke="#E5E5E5" stroke-width="1"/>
  <text x="28" y="191" fill="#111111" font-family="monospace" font-size="11" font-weight="500">${safePath}</text>
  <text x="28" y="209" fill="#737373" font-family="monospace" font-size="10">${safeContact}</text>
  <rect x="${qrBoxX}" y="${qrBoxY}" width="${qrBoxSize}" height="${qrBoxSize}" rx="11" fill="#FFFFFF" stroke="#E5E5E5"/>
  <g transform="translate(${qrInnerOffsetX.toFixed(2)}, ${qrInnerOffsetY.toFixed(2)}) scale(${qrScale.toFixed(6)})">
    <rect width="${qrData.totalSize}" height="${qrData.totalSize}" fill="#FFFFFF"/>
    <path d="${qrSvgPath}" fill="#111111" shape-rendering="crispEdges"/>
  </g>
  <text x="${qrBoxX + qrBoxSize / 2}" y="${qrBoxY + qrBoxSize + 18}" text-anchor="middle" fill="#737373" font-family="system-ui, -apple-system, sans-serif" font-size="9.5">Scan to browse inventory</text>
</svg>`.trim();

    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${store.handle}-card.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showTempNotice('SVG downloaded');
  };

  return (
    <div className="apple-card bg-white dark:bg-[#141416] border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl overflow-hidden">
      <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5]/80 dark:border-[#262626] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.015em]">
            Share store
          </h2>
          {sharedNotice && (
            <p className="text-xs font-medium text-[#111111] dark:text-[#FAFAFA] mt-0.5">
              {sharedNotice}
            </p>
          )}
        </div>

        <div className="inline-flex items-center p-1 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl">
          <button
            type="button"
            onClick={() => setShareTab('link')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              shareTab === 'link'
                ? 'bg-white dark:bg-[#111111] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                : 'text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Share Link</span>
          </button>
          <button
            type="button"
            onClick={() => setShareTab('card')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              shareTab === 'card'
                ? 'bg-white dark:bg-[#111111] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                : 'text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>QR Card</span>
          </button>
        </div>
      </div>

      {shareTab === 'link' ? (
        <div className="p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-[#737373]">
                Store address
              </label>
              <span className="text-[11px] font-mono text-[#737373]">
                {displayPath}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="flex-1 min-w-0 px-4 py-3 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl text-xs font-mono text-[#111111] dark:text-[#FAFAFA] truncate">
                {liveUrl}
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-3 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-xl hover:opacity-85 transition-opacity whitespace-nowrap shrink-0"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Share on WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={handleNativeShareLink}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>More share options</span>
            </button>
          </div>

          <div className="pt-4 border-t border-[#E5E5E5]/80 dark:border-[#262626] flex flex-wrap items-center justify-between gap-3">
            <a
              href={emailShareUrl}
              className="text-xs text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors py-1"
            >
              Share via email
            </a>
            <a
              href={liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium hover:opacity-75 transition-opacity py-1"
            >
              <span>Open storefront</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#737373]" />
            </a>
          </div>
        </div>
      ) : (
        <div className="p-5 sm:p-6 space-y-5">
          <div className="bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-2xl p-4 sm:p-6 flex justify-center">
            <div className="apple-card w-full max-w-md bg-white text-[#111111] border border-[#E5E5E5]/80 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="min-w-0 flex-1 space-y-3.5">
                <div className="flex items-center gap-2.5">
                  <StoreLogo
                    name={store.name}
                    logoText={store.logoText}
                    logoUrl={store.logoUrl}
                    size="md"
                    inverted
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#737373] truncate">
                      {store.businessCategory}
                    </p>
                    <p className="text-[11px] text-[#737373] truncate">
                      {store.location}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-lg font-semibold tracking-[-0.02em] text-[#111111] truncate">
                    {store.name}
                  </p>
                  <p className="text-xs text-[#737373] line-clamp-2 mt-1 leading-relaxed">
                    {store.description}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-[#E5E5E5] space-y-0.5">
                  <p className="text-xs font-mono text-[#111111] truncate">
                    {displayPath}
                  </p>
                  <p className="text-[11px] font-mono text-[#737373] truncate">
                    {store.showWhatsappPublicly === false
                      ? 'WhatsApp via storefront'
                      : store.whatsapp}
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex sm:flex-col items-center gap-2 sm:gap-1.5">
                <div className="p-2 bg-white border border-[#E5E5E5] rounded-xl">
                  <svg
                    viewBox={`0 0 ${qrData.totalSize} ${qrData.totalSize}`}
                    className="w-24 h-24 sm:w-28 sm:h-28"
                    role="img"
                    aria-label={`QR code for ${store.name}`}
                  >
                    <rect
                      width={qrData.totalSize}
                      height={qrData.totalSize}
                      fill="#FFFFFF"
                    />
                    <path
                      d={qrSvgPath}
                      fill="#111111"
                      shapeRendering="crispEdges"
                    />
                  </svg>
                </div>
                <span className="text-[10px] text-[#737373]">
                  Scan to browse
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={downloadingPng}
              onClick={handleDownloadPng}
              className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85 transition-opacity disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingPng ? 'Generating...' : 'Download PNG'}</span>
            </button>

            <button
              type="button"
              onClick={handleShareCard}
              className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium border border-[#E5E5E5] dark:border-[#262626] rounded-full hover:bg-[#F5F5F7] dark:hover:bg-[#1C1C1E] transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share card</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadSvg}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs text-[#737373] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap"
            >
              <span>SVG</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
