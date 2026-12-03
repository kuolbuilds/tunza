import QRCode from 'qrcode';

export const QR_QUIET_ZONE = 4;

export interface QrMatrixData {
  /** Raw QR module matrix without quiet zone */
  modules: boolean[][];
  /** Number of modules along one side (without quiet zone) */
  size: number;
  /** Total modules including quiet zone on both sides */
  totalSize: number;
  /** Quiet zone thickness in modules */
  quietZone: number;
}

export function generateQrMatrix(
  value: string,
  quietZone = QR_QUIET_ZONE
): QrMatrixData {
  const safeValue = value.trim() || 'https://tunza.shop';
  const qr = QRCode.create(safeValue, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const modules: boolean[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => qr.modules.get(r, c) !== 0)
  );

  return {
    modules,
    size,
    totalSize: size + quietZone * 2,
    quietZone,
  };
}

export function buildQrSvgPath(data: QrMatrixData): string {
  const parts: string[] = [];
  const { modules, quietZone } = data;

  for (let r = 0; r < modules.length; r++) {
    const row = modules[r];
    let c = 0;
    while (c < row.length) {
      if (!row[c]) {
        c++;
        continue;
      }
      const startCol = c;
      while (c < row.length && row[c]) {
        c++;
      }
      const runLen = c - startCol;
      parts.push(`M${startCol + quietZone} ${r + quietZone}h${runLen}v1h-${runLen}z`);
    }
  }

  return parts.join('');
}
