import { inject, Injectable, OnDestroy } from '@angular/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { BitmapFontManager, BitmapText, Container, FederatedPointerEvent, FillGradient, Graphics, Rectangle, Text, TextStyle, Ticker } from 'pixi.js';
import { gsap } from 'gsap/gsap-core';
import { RadioLine, SPEAKER_COLORS } from '../models/story.model';
import { energyLabelStyle, fontAwesomeStyle, icons, uiColors } from '../style-constants';
import { GameShipService } from './game-ship.service';
import { TranslationService } from './translation.service';
import { UpdatableService } from './updatable.service';

const HEADER_TOP_PADDING = 20;
const HEADER_LINE_SPACING = 22;
const HEADER_SIDE_PADDING = 8;
const DOUBLE = 2;
const TRIPPLE = 3;
const PAUSE_BUTTON_FONT_SIZE = 20;
const PAUSE_BUTTON_HIT_AREA_SIZE = 44;
const BOSS_WARNING_FONT_SIZE = 28;
const BOSS_WARNING_STROKE_WIDTH = 4;
const BOSS_WARNING_DISPLAY_MS = 2800;
const BOSS_WARNING_FADE_S = 0.6;
const SCREEN_CENTER_DIVIDER = 2;
// floating popup / HUD constants (avoid magic numbers)
const FLOAT_POP_OFFSET_X = 20;
const FLOAT_POP_OFFSET_Y = 8;
const FLOAT_START_SCALE = 1.2;
const FLOAT_SCALE_BACK_DURATION = 0.12;
const FLOAT_POP_DURATION = 0.9;
const FLOAT_UP_DISTANCE = 40;
const HUD_LABEL_SPACING = 8;
const COMBO_POP_START_SCALE = 1.4;
// Health animation & flash constants
const HEALTH_TWEEN_DURATION = 0.25;
const DAMAGE_FLASH_DURATION = 0.12;
const LOW_HEALTH_THRESHOLD = 30; // percent
const PULSE_DURATION = 0.6;
const PULSE_SCALE = 1.15;
const MIN_HEALTH_DELTA = 0.05;
// HUD frame: dark glass behind the counters and the pause button, framed energy bar
const ENERGY_BAR_WIDTH = 100;
const ENERGY_BAR_HEIGHT = 7;
const ENERGY_TRACK_PADDING = 2;
const HUD_GLASS_ALPHA = 0.45;
const HUD_EDGE_ALPHA = 0.5;
const HUD_PANEL_PADDING = 6;
const HUD_PANEL_RADIUS = 10;
// room for the combo label left of the counters
const HUD_COMBO_ROOM = 30;
const PAUSE_BACKING_RADIUS = 20;
// Achievement banner constants
const ACHIEVEMENT_BANNER_WIDTH = 220;
const ACHIEVEMENT_BANNER_HEIGHT = 44;
const ACHIEVEMENT_BANNER_PADDING = 8;
const ACHIEVEMENT_BANNER_RADIUS = 8;
const ACHIEVEMENT_BANNER_FONT_SIZE = 11;
const ACHIEVEMENT_BANNER_TITLE_SIZE = 13;
const ACHIEVEMENT_BANNER_BG_COLOR = 0x1a1a2e;
const ACHIEVEMENT_BANNER_BORDER_COLOR = 0xffd700;
const ACHIEVEMENT_BANNER_BORDER_WIDTH = 2;
const ACHIEVEMENT_BANNER_SHOW_MS = 3000;
const ACHIEVEMENT_BANNER_SLIDE_DURATION = 0.4;
const ACHIEVEMENT_BANNER_FADE_DURATION = 0.3;
const ACHIEVEMENT_BANNER_SUBTITLE_SPACER = 4;
// Stage announcement constants
const COUNTDOWN_FONT_SIZE = 64;
const COUNTDOWN_STEP_S = 0.5;
const COUNTDOWN_START_SCALE = 1.8;
const STAGE_ANNOUNCEMENT_FONT_SIZE = 30;
const STAGE_ANNOUNCEMENT_STROKE_WIDTH = 4;
const STAGE_ANNOUNCEMENT_DISPLAY_MS = 2000;
const STAGE_ANNOUNCEMENT_FADE_S = 0.5;
const STAGE_ANNOUNCEMENT_Y_OFFSET = 60;
// eslint-disable-next-line no-magic-numbers
const STAGE_ANNOUNCEMENT_FILL_COLOR = 0xffdd00;
// eslint-disable-next-line no-magic-numbers
const STAGE_ANNOUNCEMENT_STROKE_COLOR = 0x000000;
// Screen shake constants
const SHAKE_AMPLITUDE = 6;
const SHAKE_STEP_DURATION_S = 0.05;
const SHAKE_REPEAT_COUNT = 5;
const SHAKE_DECAY = 0.7;
const FLASH_DURATION_S = 0.25;
// haptic strength follows the shake: big explosion light, hit medium, boss heavy
const LIGHT_IMPACT_MAX_SHAKE_PX = 4;
const HEAVY_IMPACT_MIN_SHAKE_PX = 10;
// many hits per second would otherwise buzz non-stop
const MIN_VIBRATION_GAP_MS = 100;
const EFFECTS_OFF_STORAGE_KEY = 'effects-off';

function readEffectsOff(): boolean {
  try {
    const stored = window.localStorage.getItem(EFFECTS_OFF_STORAGE_KEY);
    // until the player decides, follow the system's "reduce motion" setting
    return stored === null ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : stored === 'true';
  } catch {
    return false;
  }
}
const ITEM_NOT_FOUND_INDEX = -1;
// Radio message constants
const RADIO_MAX_WIDTH = 320;
const RADIO_PADDING = 8;
// one line below the health bar
const RADIO_TOP = HEADER_TOP_PADDING + HEADER_LINE_SPACING * (TRIPPLE + 1);
const RADIO_RADIUS = 8;
const RADIO_SPEAKER_SIZE = 11;
const RADIO_TEXT_SIZE = 13;
const RADIO_LINE_GAP = 2;
const RADIO_BORDER_WIDTH = 2;
const RADIO_BG_COLOR = 0x0a0f1e;
const RADIO_BG_ALPHA = 0.85;
const RADIO_FADE_S = 0.3;
// long lines stay up longer, so they can be read while dodging
const RADIO_MIN_DISPLAY_MS = 2500;
const RADIO_MS_PER_CHAR = 50;

// combo x1..x5 runs from white over yellow and orange to red
// eslint-disable-next-line no-magic-numbers
const COMBO_COLORS = [0xffffff, 0xffee55, 0xffbb33, 0xff7722, 0xff3333];

export function getComboColor(combo: number): number {
  return COMBO_COLORS[Math.min(Math.max(combo, 1), COMBO_COLORS.length) - 1];
}

@Injectable()
export class GameScreenService extends UpdatableService implements OnDestroy {
  readonly #ship = inject(GameShipService);
  readonly #translation = inject(TranslationService);

  // health animation fields
  // inferred from previous width (100px / 10)
  // eslint-disable-next-line @typescript-eslint/naming-convention, no-magic-numbers
  private readonly maxHealthUnits = 10;
  private lastHealth = 0;
  private isPulsing = false;
  private damageOverlay?: Graphics;
  private effectsOff = readEffectsOff();
  private lastVibration = -Infinity;

  private readonly points = new Text({ text: `${icons.points}  0000000`, style: fontAwesomeStyle });
  private readonly coinLabel = new Text({ text: `${icons.coin}  0000000`, style: fontAwesomeStyle });
  private readonly levelLabel = new Text({ text: `${icons.level}  0000001`, style: fontAwesomeStyle });
  private readonly comboLabel = new Text({ text: `x1`, style: fontAwesomeStyle });

  // Floating score popup container and style
  private readonly floatingContainer = new Container();
  private readonly floatingTextStyle = new TextStyle({
    fontFamily: 'Arial',
    fontSize: 18,
    fontWeight: 'bold',
    fill: 0xffffff,
    stroke: {
      // eslint-disable-next-line no-magic-numbers
      color: 0x000000,
      width: 2,
    },
    align: 'center',
  });


  // radio banners live in their own layer above enemies and meteors spawned later
  private readonly radioLayer = new Container();
  private readonly radioQueue: RadioLine[] = [];
  private radioBanner?: Container;
  // counted down in update(), which only runs while the game is not paused
  private radioRemainingMs = 0;

  private lifesLabel: Graphics | undefined;
  private pauseButton?: Text;
  private readonly pauseBacking = new Graphics();

  /** Pending announcement timeouts and their associated Text nodes, cleared on destroy. */
  private readonly pendingAnnouncements: Array<{ handle: ReturnType<typeof setTimeout>; text: Text }> = [];

  onPause?: () => void;

  set kills(value: number) {
    // eslint-disable-next-line no-magic-numbers
    this.points!.text = `${icons.points}  ${value.toString().padStart(7, '0')}`;
  }

  set level(value: number) {
    // eslint-disable-next-line no-magic-numbers
    this.levelLabel!.text = `${icons.level}  ${value.toString().padStart(7, '0')}`;
  }

  set coins(value: number) {
    // eslint-disable-next-line no-magic-numbers
    this.coinLabel!.text = `${icons.coin}  ${value.toString().padStart(7, '0')}`;
  }

  set combo(value: number) {
    this.comboLabel.text = `x${value}`;
    this.comboLabel.tint = getComboColor(value);
    // position combo label left of coin label
    this.comboLabel.x = this.coinLabel.x - this.comboLabel.width - HUD_LABEL_SPACING;
    this.comboLabel.y = this.coinLabel.y;
    // pop animation
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    this.comboLabel.scale.set(COMBO_POP_START_SCALE);
    void gsap.to(this.comboLabel.scale, { x: 1, y: 1, duration: FLOAT_SCALE_BACK_DURATION });
  }

  // highestCombo is received but not displayed in HUD; setter kept for compatibility
  set highestCombo(_value: number) {
    // no-op for now
  }

  /** Hidden while paused, since the layer would otherwise sit above the pause menu. */
  set radioVisible(visible: boolean) {
    this.radioLayer.visible = visible;
  }

  set pauseButtonVisible(visible: boolean) {
    if (this.pauseButton) {
      this.pauseButton.visible = visible;
    }
    this.pauseBacking.visible = visible;
  }

  private set lifes(value: number) {
    // Smoothly animate health bar using scale.x instead of directly setting width.
    if (!this.lifesLabel) {
      return;
    }

    // clamp value
    const clamped = Math.max(0, Math.min(value, this.maxHealthUnits));
    const targetScaleX = clamped / this.maxHealthUnits;

    // ignore tiny changes
    if (Math.abs(clamped - this.lastHealth) < MIN_HEALTH_DELTA) {
      this.lastHealth = clamped;
      return;
    }

    // if health decreased -> damage flash
    if (clamped < this.lastHealth) {
      this.showDamageFlash();
    }

    // kill any running health tween and start a smooth one
    try {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      gsap.killTweensOf(this.lifesLabel.scale);
    } catch {}
    gsap.to(this.lifesLabel.scale, { x: targetScaleX, duration: HEALTH_TWEEN_DURATION, ease: 'power2.out' });

    // low-health pulse control (percentage)
    const pct = targetScaleX;
    // eslint-disable-next-line no-magic-numbers
    const lowThreshold = LOW_HEALTH_THRESHOLD / 100;
    if (pct <= lowThreshold && !this.isPulsing) {
      this.startPulse();
    } else if (pct > lowThreshold && this.isPulsing) {
      this.stopPulse();
    }

    this.lastHealth = clamped;
  }

  init(): void {
    // draw the glyph atlases of the BitmapText labels now, behind the loading screen, instead of on the first hit
    BitmapFontManager.getFont('0123456789+-x★🛡', energyLabelStyle);
    BitmapFontManager.getFont('0123456789+-x★🛡', this.floatingTextStyle);

    this.points.x = this.application.screen.width - this.points.width - HEADER_SIDE_PADDING;
    this.points.y = HEADER_TOP_PADDING + HEADER_LINE_SPACING * DOUBLE;
    this.addHudPanel();
    this.addToStage(this.points);

    const energyBarContainer = new Container();
    const track = new Graphics()
      .roundRect(
        HEADER_SIDE_PADDING - ENERGY_TRACK_PADDING,
        HEADER_TOP_PADDING + HEADER_LINE_SPACING * TRIPPLE - ENERGY_TRACK_PADDING,
        ENERGY_BAR_WIDTH + ENERGY_TRACK_PADDING * DOUBLE,
        ENERGY_BAR_HEIGHT + ENERGY_TRACK_PADDING * DOUBLE,
        ENERGY_BAR_HEIGHT,
      )
      .fill({ color: uiColors.backdrop, alpha: HUD_GLASS_ALPHA })
      .stroke({ color: uiColors.accent, width: 1, alpha: HUD_EDGE_ALPHA });
    energyBarContainer.addChild(track);
    this.lifesLabel = new Graphics()
      .roundRect(0, 0, ENERGY_BAR_WIDTH, ENERGY_BAR_HEIGHT, ENERGY_BAR_HEIGHT / DOUBLE)
      .fill(new FillGradient({
        type: 'linear',
        start: { x: 0, y: 0 },
        end: { x: 1, y: 0 },
        colorStops: [{ offset: 0, color: uiColors.accent }, { offset: 1, color: uiColors.success }],
        textureSpace: 'local',
      }));
    // ensure scale is reset and origin at left so scale.x shrinks from left to right
    this.lifesLabel.scale.set(1, 1);
    this.lifesLabel.x = HEADER_SIDE_PADDING;
    this.lifesLabel.y = HEADER_TOP_PADDING + HEADER_LINE_SPACING * TRIPPLE;

    // red damage overlay sits above the health bar and is used for quick flash
    this.damageOverlay = new Graphics();
    // eslint-disable-next-line no-magic-numbers
    this.damageOverlay.fill(0xff0000);
    // same size as health bar
    this.damageOverlay.roundRect(0, 0, ENERGY_BAR_WIDTH, ENERGY_BAR_HEIGHT, ENERGY_BAR_HEIGHT / DOUBLE);
    this.damageOverlay.fill();
    this.damageOverlay.alpha = 0;
    this.damageOverlay.x = this.lifesLabel.x;
    this.damageOverlay.y = this.lifesLabel.y;
    energyBarContainer.addChild(this.lifesLabel);
    energyBarContainer.addChild(this.damageOverlay);
    this.addToStage(energyBarContainer);


    this.levelLabel.x = this.application.screen.width - this.levelLabel.width - HEADER_SIDE_PADDING;
    this.levelLabel.y = HEADER_TOP_PADDING + HEADER_LINE_SPACING;
    this.addToStage(this.levelLabel);

    this.coinLabel.x = this.application.screen.width - this.coinLabel.width - HEADER_SIDE_PADDING;
    this.coinLabel.y = HEADER_TOP_PADDING;
    this.addToStage(this.coinLabel);

    // combo label sits left of the coin label
    this.comboLabel.x = this.coinLabel.x - this.comboLabel.width - HUD_LABEL_SPACING;
    this.comboLabel.y = this.coinLabel.y;
    this.addToStage(this.comboLabel);
    // add floating popup container to the stage (for +score popups)
    this.addToStage(this.floatingContainer);
    this.radioLayer.eventMode = 'none';
    // a non-zero zIndex makes Pixi 8 turn on sortableChildren for the whole stage, so the layer stays on top
    this.radioLayer.zIndex = 1;
    this.addToStage(this.radioLayer);

    this.pauseButton = new Text({
      text: icons.pause,
      style: new TextStyle({
        fontFamily: 'Font Awesome 6 Free',
        fontWeight: '900',
        fontSize: PAUSE_BUTTON_FONT_SIZE,
        fill: 0xffffff,
      }),
    });
    this.pauseButton.x = HEADER_SIDE_PADDING;
    this.pauseButton.y = HEADER_TOP_PADDING;
    this.pauseButton.visible = false;
    this.pauseBacking
      .circle(
        this.pauseButton.x + this.pauseButton.width / DOUBLE,
        this.pauseButton.y + this.pauseButton.height / DOUBLE,
        PAUSE_BACKING_RADIUS,
      )
      .fill({ color: uiColors.backdrop, alpha: HUD_GLASS_ALPHA })
      .stroke({ color: uiColors.accent, width: 1.5, alpha: HUD_EDGE_ALPHA });
    this.pauseBacking.visible = false;
    this.pauseBacking.eventMode = 'none';
    this.addToStage(this.pauseBacking);
    this.pauseButton.eventMode = 'static';
    this.pauseButton.hitArea = new Rectangle(0, 0, PAUSE_BUTTON_HIT_AREA_SIZE, PAUSE_BUTTON_HIT_AREA_SIZE);
    this.pauseButton.cursor = 'pointer';
    this.pauseButton.on('pointerdown', (event: FederatedPointerEvent): void => {
      if (!this.pauseButton?.visible) {
        return;
      }
      event.stopPropagation();
      this.onPause?.();
    });
    this.addToStage(this.pauseButton);
  }

  update(ticker: Ticker): void {
    if (this.radioBanner && this.radioRemainingMs > 0) {
      this.radioRemainingMs -= ticker.deltaMS;
      if (this.radioRemainingMs <= 0) {
        this.hideRadioBanner(this.radioBanner);
      }
    }
    this.lifes = this.#ship.instance.energy;
  }

  /** Dark glass behind the coin, level and kill counters, so they stay readable over bright landscapes. */
  private addHudPanel(): void {
    const right = this.application.screen.width - HEADER_SIDE_PADDING + HUD_PANEL_PADDING;
    const left = this.points.x - HUD_COMBO_ROOM - HUD_PANEL_PADDING;
    const top = HEADER_TOP_PADDING - HUD_PANEL_PADDING;
    const bottom = this.points.y + this.points.height + HUD_PANEL_PADDING;
    const panel = new Graphics()
      .roundRect(left, top, right - left, bottom - top, HUD_PANEL_RADIUS)
      .fill({ color: uiColors.backdrop, alpha: HUD_GLASS_ALPHA })
      .stroke({ color: uiColors.accent, width: 1, alpha: HUD_EDGE_ALPHA });
    panel.eventMode = 'none';
    this.addToStage(panel);
  }

  // zeigt kurz einen roten Flash über der Gesundheitsleiste
  private showDamageFlash(): void {
    if (!this.damageOverlay) {
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      gsap.killTweensOf(this.damageOverlay);
    } catch {}
    this.damageOverlay.alpha = 0.6;
    this.damageOverlay.visible = true;
    gsap.to(this.damageOverlay, {
      alpha: 0,
      duration: DAMAGE_FLASH_DURATION,
      ease: 'power1.out',
      onComplete: () => {
        if (this.damageOverlay) {
          this.damageOverlay.visible = false;
        }
      },
    });
  }

  // startet pulse tween (skaliert y leicht) für low-health
  private startPulse(): void {
    if (!this.lifesLabel) {
      return;
    }
    this.isPulsing = true;
    try {
      gsap.killTweensOf(this.lifesLabel.scale);
    } catch {}
    // eslint-disable-next-line no-magic-numbers
    gsap.to(this.lifesLabel.scale, { y: PULSE_SCALE, duration: PULSE_DURATION / 2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  // stoppt Pulse und stellt scale.y wieder her
  private stopPulse(): void {
    if (!this.lifesLabel) {
      this.isPulsing = false;
      return;
    }
    try {
      gsap.killTweensOf(this.lifesLabel.scale);
    } catch {}
    gsap.to(this.lifesLabel.scale, { y: 1, duration: 0.12, ease: 'power1.out' });
    this.isPulsing = false;
  }

  ngOnDestroy(): void {
    // cancel pending announcement timers and clean up any visible text nodes
    for (const { handle, text } of this.pendingAnnouncements) {
      clearTimeout(handle);
      text.parent?.removeChild(text);
      text.destroy();
    }
    this.pendingAnnouncements.length = 0;
    this.clearRadioMessages();
    try {
      // kill any running tweens to avoid running after destroy
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      if (this.lifesLabel?.scale) {
        gsap.killTweensOf(this.lifesLabel.scale);
      }
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      if (this.damageOverlay) {
        gsap.killTweensOf(this.damageOverlay);
      }
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      gsap.killTweensOf(this.floatingContainer);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      gsap.killTweensOf(this.application.stage, 'x,y');
      this.application.stage.position.set(0);
    } catch {}
  }

  /**
   * Zeigt ein kleines animiertes Text-Popup an (z.B. "+5") und entfernt es nach der Animation.
   */
  // eslint-disable-next-line max-params
  showFloatingText(text: string, x?: number, y?: number, color = COMBO_COLORS[0], scale = 1): void {
    // BitmapText: popups come and go every kill, and canvas Text renders and uploads a texture for each one
    const txt = new BitmapText({ text, style: this.floatingTextStyle });
    txt.tint = color;
    // eslint-disable-next-line no-magic-numbers
    txt.anchor.set(0.5);
    txt.x = x ?? (this.points.x - FLOAT_POP_OFFSET_X);
    txt.y = y ?? (this.points.y + FLOAT_POP_OFFSET_Y);
    // start slightly bigger for a pop effect
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    txt.scale.set(FLOAT_START_SCALE * scale);
    this.floatingContainer.addChild(txt);

    // small pop back to normal
    void gsap.to(txt.scale, { x: scale, y: scale, duration: FLOAT_SCALE_BACK_DURATION });

    // float up and fade out
    void gsap.to(txt, {
      y: txt.y - FLOAT_UP_DISTANCE,
      alpha: 0,
      duration: FLOAT_POP_DURATION,
      ease: 'power1.out',
      onComplete: () => {
        txt.parent?.removeChild(txt);
        txt.destroy();
      },
    });
  }

  showBossWarning(): void {
    const warning = new Text({
      text: '⚠ BOSS APPROACHING ⚠',
      style: new TextStyle({
        fontFamily: 'Arial',
        fontSize: BOSS_WARNING_FONT_SIZE,
        fontWeight: 'bold',
        // eslint-disable-next-line no-magic-numbers
        fill: 0xff3333,
        stroke: {
          // eslint-disable-next-line no-magic-numbers
          color: 0x000000,
          width: BOSS_WARNING_STROKE_WIDTH,
        },
        align: 'center',
      }),
    });
    // eslint-disable-next-line no-magic-numbers
    warning.anchor.set(0.5);
    warning.x = this.application.screen.width / SCREEN_CENTER_DIVIDER;
    warning.y = this.application.screen.height / SCREEN_CENTER_DIVIDER;
    this.addToStage(warning);

    setTimeout(() => {
      void gsap.to(warning, {
        alpha: 0,
        duration: BOSS_WARNING_FADE_S,
        onComplete: () => {
          warning.parent?.removeChild(warning);
          warning.destroy();
        },
      });
    }, BOSS_WARNING_DISPLAY_MS);
  }

  /** Counts down from `from` to 1 in the middle of the screen; resolves when the countdown is over. */
  async showCountdown(from: number): Promise<void> {
    const text = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: 'Arial',
        fontSize: COUNTDOWN_FONT_SIZE,
        fontWeight: 'bold',
        fill: STAGE_ANNOUNCEMENT_FILL_COLOR,
        stroke: { color: STAGE_ANNOUNCEMENT_STROKE_COLOR, width: STAGE_ANNOUNCEMENT_STROKE_WIDTH },
      }),
    });
    // eslint-disable-next-line no-magic-numbers
    text.anchor.set(0.5);
    text.x = this.application.screen.width / SCREEN_CENTER_DIVIDER;
    text.y = this.application.screen.height / SCREEN_CENTER_DIVIDER;
    this.addToStage(text);
    for (let value = from; value > 0; value--) {
      text.text = String(value);
      text.alpha = 1;
      text.scale.set(COUNTDOWN_START_SCALE);
      gsap.to(text, { alpha: 0, duration: COUNTDOWN_STEP_S, ease: 'power2.in' });
      await gsap.to(text.scale, { x: 1, y: 1, duration: COUNTDOWN_STEP_S, ease: 'power2.out' });
    }
    text.parent?.removeChild(text);
    text.destroy();
  }

  /** Displays a golden "★ STAGE X ★" announcement banner on screen. */
  showStageAnnouncement(stage: number): void {
    const text = new Text({
      text: `★ STAGE ${stage} ★`,
      style: new TextStyle({
        fontFamily: 'Arial',
        fontSize: STAGE_ANNOUNCEMENT_FONT_SIZE,
        fontWeight: 'bold',
        fill: STAGE_ANNOUNCEMENT_FILL_COLOR,
        stroke: {
          color: STAGE_ANNOUNCEMENT_STROKE_COLOR,
          width: STAGE_ANNOUNCEMENT_STROKE_WIDTH,
        },
        align: 'center',
      }),
    });
    // eslint-disable-next-line no-magic-numbers
    text.anchor.set(0.5);
    text.x = this.application.screen.width / SCREEN_CENTER_DIVIDER;
    text.y = this.application.screen.height / SCREEN_CENTER_DIVIDER - STAGE_ANNOUNCEMENT_Y_OFFSET;
    this.addToStage(text);

    const handle = setTimeout(() => {
      const idx = this.pendingAnnouncements.findIndex((a) => a.handle === handle);
      if (idx !== ITEM_NOT_FOUND_INDEX) {
        this.pendingAnnouncements.splice(idx, 1);
      }
      void gsap.to(text, {
        alpha: 0,
        duration: STAGE_ANNOUNCEMENT_FADE_S,
        onComplete: () => {
          text.parent?.removeChild(text);
          text.destroy();
        },
      });
    }, STAGE_ANNOUNCEMENT_DISPLAY_MS);
    this.pendingAnnouncements.push({ handle, text });
  }

  /** Queues radio lines; they show one after another in a banner below the HUD. */
  showRadioMessages(lines: RadioLine[]): void {
    this.radioQueue.push(...lines);
    if (!this.radioBanner) {
      this.showNextRadioMessage();
    }
  }

  clearRadioMessages(): void {
    this.radioQueue.length = 0;
    this.radioRemainingMs = 0;
    if (this.radioBanner) {
      gsap.killTweensOf(this.radioBanner);
      this.radioBanner.destroy({ children: true });
      this.radioBanner = undefined;
    }
  }

  private showNextRadioMessage(): void {
    const line = this.radioQueue.shift();
    if (!line) {
      this.radioBanner = undefined;
      return;
    }

    const width = Math.min(RADIO_MAX_WIDTH, this.application.screen.width - HEADER_SIDE_PADDING * DOUBLE);
    const color = SPEAKER_COLORS[line.speaker];
    const speaker = new Text({
      text: `📡 ${this.#translation.getTranslation(`story.speaker.${line.speaker}`)}`,
      style: { fontFamily: 'Arial', fontSize: RADIO_SPEAKER_SIZE, fontWeight: 'bold', fill: color },
    });
    speaker.position.set(RADIO_PADDING);
    const text = this.#translation.getTranslation(line.text);
    const message = new Text({
      text,
      style: {
        fontFamily: 'Arial',
        fontSize: RADIO_TEXT_SIZE,
        fill: 0xffffff,
        wordWrap: true,
        wordWrapWidth: width - RADIO_PADDING * DOUBLE,
      },
    });
    message.position.set(RADIO_PADDING, speaker.y + speaker.height + RADIO_LINE_GAP);
    const background = new Graphics()
      .roundRect(0, 0, width, message.y + message.height + RADIO_PADDING, RADIO_RADIUS)
      .fill({ color: RADIO_BG_COLOR, alpha: RADIO_BG_ALPHA })
      .stroke({ color, width: RADIO_BORDER_WIDTH });

    const banner = new Container();
    banner.addChild(background, speaker, message);
    banner.position.set((this.application.screen.width - width) / SCREEN_CENTER_DIVIDER, RADIO_TOP);
    banner.alpha = 0;
    this.radioLayer.addChild(banner);
    this.radioBanner = banner;

    void gsap.to(banner, { alpha: 1, duration: RADIO_FADE_S });
    this.radioRemainingMs = Math.max(RADIO_MIN_DISPLAY_MS, text.length * RADIO_MS_PER_CHAR);
  }

  private hideRadioBanner(banner: Container): void {
    void gsap.to(banner, {
      alpha: 0,
      duration: RADIO_FADE_S,
      onComplete: () => {
        banner.destroy({ children: true });
        this.showNextRadioMessage();
      },
    });
  }

  /** Screen shake, full-screen flashes and phone vibration; switchable in the settings. */
  get effectsEnabled(): boolean {
    return !this.effectsOff;
  }

  set effectsEnabled(value: boolean) {
    this.effectsOff = !value;
    try {
      window.localStorage.setItem(EFFECTS_OFF_STORAGE_KEY, String(!value));
    } catch {
      // ignore storage errors
    }
  }

  /** Briefly shakes the game stage in a random, decaying direction and vibrates the phone; amplitude in px. */
  applyScreenShake(amplitude = SHAKE_AMPLITUDE): void {
    if (this.effectsOff) {
      return;
    }
    this.vibrate(amplitude);
    const stage = this.application.stage;
    try {
      // kill only the position tweens so other stage tweens are unaffected
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      gsap.killTweensOf(stage, 'x,y');
    } catch {}
    let strength = amplitude;
    const getOffset = (): number => (Math.random() * DOUBLE - 1) * strength;
    void gsap.to(stage, {
      x: getOffset,
      y: getOffset,
      duration: SHAKE_STEP_DURATION_S,
      repeat: SHAKE_REPEAT_COUNT,
      repeatRefresh: true,
      ease: 'power1.inOut',
      onRepeat: () => {
        strength *= SHAKE_DECAY;
      },
      onComplete: () => {
        stage.position.set(0);
      },
    });
  }

  // impact() is graded on iOS and Android; the browser falls back to navigator.vibrate (iOS Safari has none)
  private vibrate(amplitude: number): void {
    const now = performance.now();
    if (now - this.lastVibration < MIN_VIBRATION_GAP_MS) {
      return;
    }
    this.lastVibration = now;
    let style = ImpactStyle.Medium;
    if (amplitude <= LIGHT_IMPACT_MAX_SHAKE_PX) {
      style = ImpactStyle.Light;
    } else if (amplitude >= HEAVY_IMPACT_MIN_SHAKE_PX) {
      style = ImpactStyle.Heavy;
    }
    Haptics.impact({ style }).catch(() => undefined);
  }

  /** Fades a full-screen color overlay out, e.g. for hits and big explosions. */
  flashScreen(color: number, alpha: number): void {
    if (this.effectsOff) {
      return;
    }
    const flash = new Graphics()
      .rect(0, 0, this.application.screen.width, this.application.screen.height)
      .fill(color);
    flash.alpha = alpha;
    flash.eventMode = 'none';
    this.application.stage.addChild(flash);
    void gsap.to(flash, {
      alpha: 0,
      duration: FLASH_DURATION_S,
      onComplete: () => flash.destroy(),
    });
  }

  /** Shows a brief achievement-unlocked banner in the top-right corner, below the HUD. */
  showAchievementBanner(icon: string, titleLine: string, rewardLine: string): void {
    const banner = new Container();

    // Background panel
    const bg = new Graphics();
    bg.roundRect(0, 0, ACHIEVEMENT_BANNER_WIDTH, ACHIEVEMENT_BANNER_HEIGHT, ACHIEVEMENT_BANNER_RADIUS);
    bg.fill({ color: ACHIEVEMENT_BANNER_BG_COLOR });
    bg.stroke({ color: ACHIEVEMENT_BANNER_BORDER_COLOR, width: ACHIEVEMENT_BANNER_BORDER_WIDTH });
    banner.addChild(bg);

    // Icon + title text
    const titleText = new Text({
      text: `${icon} ${titleLine}`,
      style: new TextStyle({
        fontFamily: 'Arial',
        fontSize: ACHIEVEMENT_BANNER_TITLE_SIZE,
        fontWeight: 'bold',
        fill: ACHIEVEMENT_BANNER_BORDER_COLOR,
      }),
    });
    titleText.x = ACHIEVEMENT_BANNER_PADDING;
    titleText.y = ACHIEVEMENT_BANNER_PADDING;
    banner.addChild(titleText);

    // Reward sub-text
    const rewardText = new Text({
      text: rewardLine,
      style: new TextStyle({
        fontFamily: 'Arial',
        fontSize: ACHIEVEMENT_BANNER_FONT_SIZE,
        fill: 0xcccccc,
      }),
    });
    rewardText.x = ACHIEVEMENT_BANNER_PADDING;
    rewardText.y = ACHIEVEMENT_BANNER_PADDING + ACHIEVEMENT_BANNER_TITLE_SIZE + ACHIEVEMENT_BANNER_SUBTITLE_SPACER;
    banner.addChild(rewardText);

    // Position: slide in from right, below the HUD (and below a radio banner, if one is showing)
    const screenWidth = this.application.screen.width;
    banner.x = screenWidth;
    banner.y = this.radioBanner
      ? this.radioBanner.y + this.radioBanner.height + ACHIEVEMENT_BANNER_PADDING
      : RADIO_TOP;
    this.addToStage(banner);

    // Slide in
    void gsap.to(banner, {
      x: screenWidth - ACHIEVEMENT_BANNER_WIDTH - ACHIEVEMENT_BANNER_PADDING,
      duration: ACHIEVEMENT_BANNER_SLIDE_DURATION,
      ease: 'back.out',
      onComplete: () => {
        // Hold, then fade out
        setTimeout(() => {
          void gsap.to(banner, {
            alpha: 0,
            duration: ACHIEVEMENT_BANNER_FADE_DURATION,
            ease: 'power1.out',
            onComplete: () => {
              banner.parent?.removeChild(banner);
              banner.destroy({ children: true });
            },
          });
        }, ACHIEVEMENT_BANNER_SHOW_MS);
      },
    });
  }
}
