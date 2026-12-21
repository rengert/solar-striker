import { getPilotRank } from '../models/pilot-rank.model';
import { CURRENT_SEASON_EVENT } from '../models/season-event.model';
import { GameService } from '../services/game.service';
import { TranslationService } from '../services/translation.service';
import { version } from '../version';
import { Popup } from './popup';
import { uiColors } from '../style-constants';

// eslint-disable-next-line no-magic-numbers
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const DAILY_SURPRISE_ICONS = ['✨', '🚀', '☄️'] as const;
const BUTTON_START_Y = -70;
const BUTTON_STEP_Y = 42;
const GRID_COLUMNS = 2;
// buttons below the main action, without 'start over'
const MENU_ENTRY_COUNT = 8;
// matches PANEL_TOP in popup.ts: the panel height is measured from there
const PANEL_TOP = -115;
const FOOTER_OFFSET = 12;
const EVENT_LABEL_HEIGHT = 20;
const RANK_LABEL_HEIGHT = 20;
const VERSION_LABEL_HEIGHT = 14;
const VERSION_LABEL_GAP = 4;
const RANK_LABEL_COLOR = uiColors.accent;
const RANK_LABEL_MAX_WIDTH = 230;

export function getDailySurpriseIcon(now: Date = new Date()): string {
  const daySinceEpoch = Math.floor(now.getTime() / DAY_IN_MS);
  const index = daySinceEpoch % DAILY_SURPRISE_ICONS.length;
  return DAILY_SURPRISE_ICONS[index];
}

/** Open missions as a count so players see at a glance that today still has rewards waiting. */
export function getDailyBadge(gameService: GameService): string {
  const open = gameService.dailyChallengeService.getToday().filter((entry) => !entry.completed).length;
  return open === 0 ? '✓' : `(${open})`;
}

interface MenuEntry {
  label: string;
  open: () => Promise<void>;
}

export class NavigationPopup extends Popup {
  constructor(gameService: GameService, translation: TranslationService) {
    const savedStage = gameService.savedStage();
    const entryCount = MENU_ENTRY_COUNT + (savedStage === null ? 0 : 1);
    const rowCount = 1 + Math.ceil(entryCount / GRID_COLUMNS);
    const footerY = BUTTON_START_Y + rowCount * BUTTON_STEP_Y + FOOTER_OFFSET;
    super(
      `${translation.getTranslation('app.title')} ${CURRENT_SEASON_EVENT?.enemyIcons[0] ?? getDailySurpriseIcon()}`,
      footerY - PANEL_TOP + RANK_LABEL_HEIGHT + VERSION_LABEL_HEIGHT + (CURRENT_SEASON_EVENT ? EVENT_LABEL_HEIGHT : 0),
    );

    // the main action gets its own row, everything else shares rows two by two
    const entries: MenuEntry[] = [
      ...(savedStage === null
        ? []
        : [{ label: translation.getTranslation('navigation.restart'), open: () => gameService.start(this) } satisfies MenuEntry]),
      { label: translation.getTranslation('navigation.campaign'), open: () => gameService.openCampaign(this) },
      { label: translation.getTranslation('navigation.hangar'), open: () => gameService.openHangar(this) },
      { label: `${translation.getTranslation('navigation.daily')} ${getDailyBadge(gameService)}`, open: () => gameService.openDailyChallenges(this) },
      { label: translation.getTranslation('navigation.highscore'), open: () => gameService.openHighscore(this) },
      { label: translation.getTranslation('navigation.achievements'), open: () => gameService.openAchievements(this) },
      { label: translation.getTranslation('navigation.library'), open: () => gameService.openLibrary(this) },
      { label: translation.getTranslation('navigation.settings'), open: () => gameService.openSettings(this) },
      { label: translation.getTranslation('navigation.credits'), open: () => gameService.openCredits(this) },
    ];
    const main = savedStage === null
      ? this.addGridButton(translation.getTranslation('navigation.start'), () => gameService.start(this), { index: 0 }, true)
      : this.addGridButton(
        translation.getTranslation('navigation.continue', { level: savedStage }),
        () => gameService.continueFromCheckpoint(this),
        { index: 0 },
        true,
      );
    main.button.y = BUTTON_START_Y;
    entries.forEach(({ label, open }, index) => {
      const row = Math.floor(index / GRID_COLUMNS);
      // an odd last entry takes the whole row
      const alone = index === entries.length - 1 && index % GRID_COLUMNS === 0;
      const { button } = this.addGridButton(
        label,
        open,
        alone ? { index: 0 } : { index: 0, column: index % GRID_COLUMNS, columns: GRID_COLUMNS },
      );
      button.y = BUTTON_START_Y + (row + 1) * BUTTON_STEP_Y;
    });

    const rank = getPilotRank(gameService.totalKills());
    const rankLabel = this.addText(
      translation.getTranslation(rank.killsToNext === undefined ? 'rank.labelMax' : 'rank.label', {
        rank: translation.getTranslation(`rank.${rank.id}`),
        kills: rank.killsToNext ?? 0,
      }),
      { size: 11, fill: RANK_LABEL_COLOR },
      { y: footerY },
    );
    // long rank names (French) must stay inside the panel
    rankLabel.scale.set(Math.min(1, RANK_LABEL_MAX_WIDTH / rankLabel.width));
    let nextY = footerY + RANK_LABEL_HEIGHT;
    if (CURRENT_SEASON_EVENT) {
      const { name, enemyIcons } = CURRENT_SEASON_EVENT;
      this.addText(`${enemyIcons.join(' ')} ${translation.getTranslation(name)}`, { size: 12 }, { y: nextY });
      nextY += EVENT_LABEL_HEIGHT;
    }
    this.addText(
      translation.getTranslation('app.version', { version: version.code }),
      { size: 9, fill: uiColors.muted },
      { y: nextY - VERSION_LABEL_GAP },
    );
  }
}
