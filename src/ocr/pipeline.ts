import { parseScrollName } from '../recognition';
import { type OcrOutput } from './engine';
import { drawCrop, preprocessImage, type Rect } from './preprocess';

type Recognize = (image: HTMLCanvasElement) => Promise<OcrOutput>;

export async function scanImage(
  source: CanvasImageSource, width: number, height: number, crop: Rect | null, recognize: Recognize,
  onTooltip?: (tooltip: HTMLCanvasElement) => void,
) {
  const { image, rect } = preprocessImage(source, width, height, crop);
  if (crop && onTooltip) onTooltip(drawCrop(source, rect));
  const output = await recognize(image);
  return { ...output, name: parseScrollName(output.text) };
}
