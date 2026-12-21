import { ButtonContainer } from '@pixi/ui';
import gsap from 'gsap/gsap-core';
import { Container, FillGradient, Graphics, GraphicsContext, Sprite, Text, Texture } from 'pixi.js';
import { LabeledButton } from '../models/pixijs/labeled-button.model';
import { uiColors } from '../style-constants';

/* eslint-disable no-magic-numbers -- the panel and button artwork below is drawn from plain numbers */
const PANEL_WIDTH = 265;
const PANEL_TOP = -115;
const PANEL_RADIUS = 14;
// the title sits centred in this band (title y = PANEL_TOP + HEADER_HEIGHT / 2)
const HEADER_HEIGHT = 38;
const CORNER_SIZE = 14;
const CORNER_INSET = 5;
const BACKDROP_ALPHA = 0.6;
const BUTTON_RADIUS = 12;
// same panel scale as the main menu, so buttons and text match on every screen
const SCREEN_FILL = 0.8;
const MAX_SCALE = 1.5;
// native size of the button texture; index slots below are spaced for it
const BUTTON_TEXTURE = { width: 190, height: 49 };
const BUTTON_SLOT_STEP = 52;
/** Shared button size for every screen, matching the main menu. */
export const BUTTON_SIZE = { width: 160, height: 36, fontSize: 12 };
// grid rows (addGridButton) span this width, so two or three buttons share one row
const GRID_WIDTH = 236;
const GRID_GAP = 8;

/** Slot row as in addButton; column counts from 0 among `columns` (default: one button over the full row). */
export interface GridCell {
  index: number;
  column?: number;
  columns?: number;
}
const BUTTON_LABEL_PADDING = 16;
const PRESSED_ALPHA = 0.75;

function createVerticalGradient(top: number, bottom: number): FillGradient {
  return new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [{ offset: 0, color: top }, { offset: 1, color: bottom }],
    textureSpace: 'local',
  });
}

/** Dark glass panel: glow, gradient body, header band with accent line and gold corner brackets. */
function drawPanel(height: number): GraphicsContext {
  const x = -PANEL_WIDTH / 2;
  const y = PANEL_TOP;
  const right = x + PANEL_WIDTH;
  const bottom = y + height;
  const g = new GraphicsContext();
  g.roundRect(x - 4, y - 4, PANEL_WIDTH + 8, height + 8, PANEL_RADIUS + 4).stroke({ color: uiColors.accent, width: 6, alpha: 0.12 });
  g.roundRect(x, y, PANEL_WIDTH, height, PANEL_RADIUS).fill({ fill: createVerticalGradient(uiColors.panelTop, uiColors.panelBottom), alpha: 0.94 });
  g.roundRect(x, y, PANEL_WIDTH, HEADER_HEIGHT, PANEL_RADIUS).fill(uiColors.header);
  g.rect(x, y + HEADER_HEIGHT / 2, PANEL_WIDTH, HEADER_HEIGHT / 2).fill(uiColors.header);
  g.roundRect(x + 3, y + 3, PANEL_WIDTH - 6, HEADER_HEIGHT / 2 - 3, PANEL_RADIUS - 3).fill({ color: 0xffffff, alpha: 0.06 });
  g.rect(x, y + HEADER_HEIGHT, PANEL_WIDTH, 1.5).fill({ color: uiColors.accent, alpha: 0.5 });
  g.rect(-50, y + HEADER_HEIGHT - 0.5, 100, 2.5).fill(uiColors.accent);
  g.roundRect(x, y, PANEL_WIDTH, height, PANEL_RADIUS).stroke({ color: uiColors.accent, width: 1.5, alpha: 0.85 });
  // HUD-style brackets in the four corners
  const corners: [number, number, number, number][] = [[x, y, 1, 1], [right, y, -1, 1], [x, bottom, 1, -1], [right, bottom, -1, -1]];
  for (const [cx, cy, dx, dy] of corners) {
    const px = cx + dx * CORNER_INSET;
    const py = cy + dy * CORNER_INSET;
    g.moveTo(px, py + dy * CORNER_SIZE).lineTo(px, py).lineTo(px + dx * CORNER_SIZE, py);
  }
  g.stroke({ color: uiColors.gold, width: 2, alpha: 0.9 });
  return g;
}

/** Button face in the native button size; addButton stretches it to BUTTON_SIZE like the old texture. */
function drawButton(primary: boolean, width: number): GraphicsContext {
  const { height } = BUTTON_TEXTURE;
  const g = new GraphicsContext();
  g.roundRect(0, 0, width, height, BUTTON_RADIUS).fill(
    createVerticalGradient(primary ? uiColors.primaryTop : uiColors.buttonTop, primary ? uiColors.primaryBottom : uiColors.buttonBottom),
  );
  g.roundRect(4, 3, width - 8, height / 2 - 3, BUTTON_RADIUS - 3).fill({ color: 0xffffff, alpha: 0.14 });
  g.roundRect(0, 0, width, height, BUTTON_RADIUS).stroke({ color: primary ? uiColors.primaryEdge : uiColors.buttonEdge, width: 2, alpha: 0.9 });
  return g;
}

function drawButtonGlow(width: number): GraphicsContext {
  const { height } = BUTTON_TEXTURE;
  return new GraphicsContext().roundRect(-3, -3, width + 6, height + 6, BUTTON_RADIUS + 3).stroke({ color: 0xffffff, width: 3, alpha: 0.7 });
}
/* eslint-enable no-magic-numbers */

// popups are rebuilt on every open but never destroyed: sharing the drawn contexts keeps GPU buffers and gradients from piling up
const sharedContexts = new Map<string, GraphicsContext>();
// unscaled face width of each button, so fitLabel knows how wide a grid button is
const faceWidths = new WeakMap<ButtonContainer, number>();

function createShared(key: string, draw: () => GraphicsContext): Graphics {
  let context = sharedContexts.get(key);
  if (!context) {
    context = draw();
    sharedContexts.set(key, context);
  }
  return new Graphics(context);
}

export abstract class Popup extends Container {
  private readonly container: Container;
  private readonly panelHeight: number;
  private readonly background: Sprite;
  private titleLabel!: Text;

  // eslint-disable-next-line no-magic-numbers
  protected constructor(title: string, height = 230) {
    super();

    // eslint-disable-next-line no-magic-numbers
    height = Math.max(height, 230);

    this.background = Sprite.from(Texture.WHITE);
    this.background.tint = uiColors.backdrop;
    this.background.eventMode = 'none';
    this.addChild(this.background);

    this.container = new Container();
    this.addChild(this.container);
    this.panelHeight = height;
    this.container.addChild(createShared(`panel-${height}`, () => drawPanel(height)));

    this.addTitle(title);
  }

  async show(): Promise<void> {
    gsap.killTweensOf(this.background);
    gsap.killTweensOf(this.container.pivot);
    this.background.alpha = 0;
    this.container.pivot.y = -400;
    gsap.to(this.background, { alpha: BACKDROP_ALPHA, duration: 0.2, ease: 'linear' });
    await gsap.to(this.container.pivot, { y: 0, duration: 0.3, ease: 'back.out' });
  }

  async hide(): Promise<void> {
    gsap.killTweensOf(this.background);
    gsap.killTweensOf(this.container.pivot);
    gsap.to(this.background, { alpha: 0, duration: 0.2, ease: 'linear' });
    await gsap.to(this.container.pivot, { y: -500, duration: 0.3, ease: 'back.in' });
  }

  resize(width: number, height: number): void {
    this.background.width = width;
    this.background.height = height;
    // fit the whole panel on screen (phones shrink it, large screens enlarge it)
    const scale = Math.min(
      MAX_SCALE,
      (width * SCREEN_FILL) / PANEL_WIDTH,
      (height * SCREEN_FILL) / this.panelHeight,
    );
    this.container.scale.set(scale);
    // eslint-disable-next-line no-magic-numbers
    this.container.x = width * 0.5;
    // eslint-disable-next-line no-magic-numbers
    this.container.y = height * 0.5 - (PANEL_TOP + this.panelHeight / 2) * scale;
  }

  protected addText(
    content: string,
    appearance: { size: number; rotated?: boolean; anchorX?: number; fill?: number },
    position: { y: number; x?: number },
  ): Text {
    const text = new Text({
      text: content,
      style: {
        fontFamily: 'DefaultFont',
        fontSize: appearance.size,
        fill: appearance.fill ?? uiColors.text,
      },
    });
    text.x = position.x ?? 0;
    text.y = position.y;
    // eslint-disable-next-line no-magic-numbers
    text.anchor.set(appearance.anchorX ?? 0.5, 0.5);
    // eslint-disable-next-line no-magic-numbers
    text.rotation = appearance.rotated ? -3.14 / 2 : 0;
    this.container.addChild(text);
    return text;
  }

  /** primary: the warm gold button for the screen's main action (start, continue). */
  protected addButton(textContent: string, callback: () => void, index: number, primary = false): LabeledButton {
    return this.createButton(textContent, callback, index, { primary, width: BUTTON_SIZE.width });
  }

  /** A button in one of `columns` equal columns of the row at slot `index` (same slots as addButton). */
  protected addGridButton(textContent: string, callback: () => void, cell: GridCell, primary = false): LabeledButton {
    const { index, column = 0, columns = 1 } = cell;
    const width = (GRID_WIDTH - (columns - 1) * GRID_GAP) / columns;
    const elements = this.createButton(textContent, callback, index, { primary, width });
    // eslint-disable-next-line no-magic-numbers
    elements.button.x = -GRID_WIDTH / 2 + column * (width + GRID_GAP);
    return elements;
  }

  private createButton(
    textContent: string,
    callback: () => void,
    index: number,
    { primary, width }: { primary: boolean; width: number },
  ): LabeledButton {
    const size = BUTTON_SIZE;
    const scaleX = size.width / BUTTON_TEXTURE.width;
    // drawn wider instead of stretched, so corners and edges look the same on every button width
    const faceWidth = Math.round(width / scaleX);
    const face = new Container();
    const glow = face.addChild(createShared(`button-glow-${faceWidth}`, () => drawButtonGlow(faceWidth)));
    glow.visible = false;
    face.addChild(createShared(`button-${primary}-${faceWidth}`, () => drawButton(primary, faceWidth)));
    const button = new ButtonContainer(face);
    faceWidths.set(button, faceWidth);
    // scale, not width/height: the glow and stroke would otherwise count into the measured size
    button.scale.set(scaleX, size.height / BUTTON_TEXTURE.height);
    // eslint-disable-next-line no-magic-numbers
    button.x = -width / 2;
    // centre the button in its slot so layouts built on the texture height keep their spacing
    // eslint-disable-next-line no-magic-numbers
    button.y = -70 + index * BUTTON_SLOT_STEP + (BUTTON_TEXTURE.height - size.height) / 2;

    const label = new Text({
      text: textContent,
      style: {
        fontFamily: 'DefaultFont',
        fontSize: size.fontSize,
        fill: 0xffffff,
        // eslint-disable-next-line no-magic-numbers
        dropShadow: { color: 0x000000, alpha: 0.5, blur: 0, distance: 1.5, angle: Math.PI / 2 },
      },
    });
    // eslint-disable-next-line no-magic-numbers
    label.anchor.set(0.5, 0.5);
    // eslint-disable-next-line no-magic-numbers
    label.x = faceWidth / 2;
    // eslint-disable-next-line no-magic-numbers
    label.y = BUTTON_TEXTURE.height / 2 + 1;
    button.addChild(label);
    Popup.fitLabel({ button, label });
    button.onPress.connect(callback);
    // hover glow and a dimmed press, so every button answers the pointer
    button.onHover.connect(() => (glow.visible = true));
    button.onOut.connect(() => (glow.visible = false));
    button.onDown.connect(() => (face.alpha = PRESSED_ALPHA));
    // touch fires no out event, so the glow also ends with the tap
    button.onUp.connect(() => {
      face.alpha = 1;
      glow.visible = false;
    });
    button.onUpOut.connect(() => (face.alpha = 1));
    this.container.addChild(button);
    return { button, label };
  }

  /** Undo the button's stretch on its label and shrink the text until it fits inside the button. */
  protected static fitLabel({ button, label }: LabeledButton): void {
    // the button texture is BUTTON_TEXTURE.width wide, so its on-screen width follows from the scale
    const buttonWidth = (faceWidths.get(button) ?? BUTTON_TEXTURE.width) * button.scale.x;
    label.scale.set(1);
    const fit = label.width > 0 ? Math.min(1, (buttonWidth - BUTTON_LABEL_PADDING) / label.width) : 1;
    label.scale.set(fit / button.scale.x, fit / button.scale.y);
  }

  protected addToContent(displayObject: Container): void {
    this.container.addChild(displayObject);
  }

  protected updateTitle(text: string): void {
    this.titleLabel.text = text;
  }

  private addTitle(text: string): void {
    this.titleLabel = new Text({
      text,
      style: {
        fontFamily: 'DefaultFont',
        fontSize: 15,
        fill: 0xffffff,
        letterSpacing: 2,
        // eslint-disable-next-line no-magic-numbers
        dropShadow: { color: uiColors.accent, alpha: 0.9, blur: 6, distance: 0 },
      },
    });
    this.titleLabel.x = 0;
    this.titleLabel.y = -96;
    // eslint-disable-next-line no-magic-numbers
    this.titleLabel.anchor.set(0.5, 0.5);
    this.container.addChild(this.titleLabel);
  }
}
