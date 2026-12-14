import { ButtonContainer } from '@pixi/ui';
import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { LabeledButton } from '../models/pixijs/labeled-button.model';
import { PlayerShipClass, PlayerShipDefinition } from '../models/player-ship-class.model';
import {
  ShipUpgradeBranch,
  ShipUpgradeDefinition,
  ShipUpgradeType,
} from '../models/ship-upgrade.model';
import { GameService } from '../services/game.service';
import { TranslationService } from '../services/translation.service';
import { BUTTON_SIZE, Popup } from './popup';
import { uiColors } from '../style-constants';

const POPUP_HEIGHT = 500;
const HALF = 0.5;
const NODE_PADDING = 6;
const TREE_TOP_GAP = 12;
// Ship selection section constants: compact cards in rows of three, description of the picked ship below
const SHIP_SECTION_Y = -70;
const SHIP_SECTION_TITLE_Y = SHIP_SECTION_Y;
const SHIP_CARD_WIDTH = 72;
const SHIP_CARD_GAP = 5;
const SHIP_CARDS_PER_ROW = 3;
const SHIP_CARDS_ROW_WIDTH =
  SHIP_CARDS_PER_ROW * SHIP_CARD_WIDTH + (SHIP_CARDS_PER_ROW - 1) * SHIP_CARD_GAP;
const SHIP_CARD_START_X = -(SHIP_CARDS_ROW_WIDTH * HALF);
const SHIP_CARD_INNER_HALF = SHIP_CARD_WIDTH * HALF;
const SHIP_CARD_Y_OFFSET = 14;
const SHIP_CARD_Y = SHIP_SECTION_Y + SHIP_CARD_Y_OFFSET;
const SHIP_CARD_HEIGHT = 40;
const SHIP_CARD_ROW_STEP = SHIP_CARD_HEIGHT + SHIP_CARD_GAP;
const SHIP_CARD_ROWS = 2;
const SHIP_CARD_PADDING = 4;
const SHIP_CARD_TITLE_Y = 9;
const SHIP_CARD_STATS_Y = 21;
const SHIP_STATUS_Y = 32;
const SHIP_CARD_COLOR = uiColors.tile;
const SHIP_CARD_ALPHA = 0.9;
const SHIP_DESC_Y = SHIP_CARD_Y + SHIP_CARD_ROWS * SHIP_CARD_ROW_STEP + NODE_PADDING;
const SHIP_ACTION_BUTTON_Y = SHIP_DESC_Y + NODE_PADDING + NODE_PADDING;

const TREE_TOP = SHIP_ACTION_BUTTON_Y + BUTTON_SIZE.height + TREE_TOP_GAP;
const BRANCHES = [ShipUpgradeBranch.weapons, ShipUpgradeBranch.armor, ShipUpgradeBranch.tech];
const BRANCH_TITLE_KEYS = {
  [ShipUpgradeBranch.weapons]: 'hangar.branch.weapons',
  [ShipUpgradeBranch.armor]: 'hangar.branch.armor',
  [ShipUpgradeBranch.tech]: 'hangar.branch.tech',
} as const;
const COLUMN_STEP = 82;
const NODE_WIDTH = 74;
const NODE_HEIGHT = 34;
const NODE_ROW_STEP = 44;
const BRANCH_TITLE_GAP = 14;
const NODE_TOP = TREE_TOP + BRANCH_TITLE_GAP;
const NODE_LEVEL_Y = 24;
const CONNECTOR_WIDTH = 3;
const NODE_COLOR = uiColors.tile;
const NODE_SELECTED_COLOR = uiColors.tileSelected;
const NODE_MAXED_COLOR = uiColors.tileDone;
const LOCKED_ALPHA = 0.4;
const NODE_ALPHA = 0.9;
const DISABLED_BUTTON_ALPHA = 0.5;
const TEXT_COLOR = uiColors.text;
const TREE_ROWS = 3;
const DETAIL_TOP = NODE_TOP + TREE_ROWS * NODE_ROW_STEP;
const DETAIL_LINE_STEP = 14;
const DETAIL_WRAP_WIDTH = 240;
const DETAIL_TITLE_Y = DETAIL_TOP;
const DETAIL_DESCRIPTION_Y = DETAIL_TOP + DETAIL_LINE_STEP;
const DETAIL_STATUS_Y = DETAIL_DESCRIPTION_Y + DETAIL_LINE_STEP;
const DETAIL_BUTTON_Y = DETAIL_STATUS_Y + DETAIL_LINE_STEP + NODE_PADDING;
const NODE_FONT_SIZE = 9;
const NODE_TITLE_Y = 10;
const TEXT_FONT_SIZE = 10;
const DETAIL_TITLE_FONT_SIZE = 12;
const BACK_BUTTON_Y = DETAIL_BUTTON_Y + BUTTON_SIZE.height + NODE_PADDING + NODE_PADDING;

const TILE_RADIUS = 6;
const TILE_EDGE_ALPHA = 0.35;

/** Rounded white tile with a light rim; tinted per state (normal, selected, maxed). */
function createTile(width: number, height: number): Graphics {
  return new Graphics()
    .roundRect(0, 0, width, height, TILE_RADIUS)
    .fill(uiColors.white)
    .roundRect(0, 0, width, height, TILE_RADIUS)
    .stroke({ color: uiColors.white, width: 1, alpha: TILE_EDGE_ALPHA });
}

interface TreeNode {
  definition: ShipUpgradeDefinition;
  background: Graphics;
  levelText: Text;
  container: Container;
}

interface UpgradeDetail {
  title: Text;
  description: Text;
  status: Text;
  button: ButtonContainer;
}

interface ShipCard {
  definition: PlayerShipDefinition;
  background: Graphics;
  status: Text;
}

export class HangarPopup extends Popup {
  private readonly treeNodes = new Map<ShipUpgradeType, TreeNode>();
  private readonly shipCards: ShipCard[] = [];
  private readonly detail: UpgradeDetail;
  private readonly shipAction: LabeledButton;
  private readonly shipDescription: Text;
  private selectedUpgrade: ShipUpgradeType;
  private selectedShip: PlayerShipClass;

  constructor(
    private readonly gameService: GameService,
    private readonly translation: TranslationService,
  ) {
    super(translation.getTranslation('hangar.title'), POPUP_HEIGHT);

    this.selectedShip = this.gameService.playerShipService.getSelectedClass();
    this.createShipSelectionSection();
    this.shipDescription = this.addTreeText('', { x: 0, y: SHIP_DESC_Y }, DETAIL_WRAP_WIDTH);
    this.shipAction = this.addButton(
      '',
      () => void this.handleShipClassAction(this.selectedShip),
      0,
    );
    this.shipAction.button.y = SHIP_ACTION_BUTTON_Y;

    this.selectedUpgrade = this.gameService.shipUpgrades.definitions[0].type;
    this.createSkillTree();
    this.detail = this.createDetail();

    const button = this.addButton(
      this.translation.getTranslation('common.back'),
      () => this.gameService.openNavigation(this),
      0,
    );
    button.button.y = BACK_BUTTON_Y;
    this.updateView();
  }

  /** One column per branch; each node sits below the node it requires, joined by a connector. */
  private createSkillTree(): void {
    BRANCHES.forEach((branch, column) => {
      const centerX = (column - 1) * COLUMN_STEP;
      this.addTreeText(
        this.translation.getTranslation(BRANCH_TITLE_KEYS[branch]),
        { x: centerX, y: TREE_TOP },
        NODE_WIDTH,
      );
      this.gameService.shipUpgrades.definitions
        .filter((definition) => definition.branch === branch)
        .forEach((definition, row) => {
          const y = NODE_TOP + row * NODE_ROW_STEP;
          if (row > 0) {
            const connector = new Sprite(Texture.WHITE);
            connector.tint = uiColors.accent;
            connector.width = CONNECTOR_WIDTH;
            connector.height = NODE_ROW_STEP - NODE_HEIGHT;
            connector.x = centerX - CONNECTOR_WIDTH * HALF;
            connector.y = y - connector.height;
            this.addToContent(connector);
          }
          this.treeNodes.set(definition.type, this.createTreeNode(definition, centerX, y));
        });
    });
  }

  private createTreeNode(definition: ShipUpgradeDefinition, centerX: number, y: number): TreeNode {
    const container = new Container();
    container.x = centerX - NODE_WIDTH * HALF;
    container.y = y;

    const background = createTile(NODE_WIDTH, NODE_HEIGHT);
    container.addChild(background);

    const title = this.createFittedText(
      this.translation.getTranslation(definition.titleKey),
      NODE_FONT_SIZE,
      NODE_WIDTH - NODE_PADDING,
    );
    title.x = NODE_WIDTH * HALF;
    title.y = NODE_TITLE_Y;
    container.addChild(title);

    const levelText = this.createFittedText('', NODE_FONT_SIZE, NODE_WIDTH - NODE_PADDING);
    levelText.x = NODE_WIDTH * HALF;
    levelText.y = NODE_LEVEL_Y;
    container.addChild(levelText);

    const button = new ButtonContainer(container);
    button.onPress.connect(() => {
      this.selectedUpgrade = definition.type;
      this.updateUpgradeView();
    });
    this.addToContent(button);

    return { definition, background, levelText, container };
  }

  private createDetail(): UpgradeDetail {
    const title = this.addTreeText(
      '',
      { x: 0, y: DETAIL_TITLE_Y },
      DETAIL_WRAP_WIDTH,
      DETAIL_TITLE_FONT_SIZE,
    );
    const description = this.addTreeText('', { x: 0, y: DETAIL_DESCRIPTION_Y }, DETAIL_WRAP_WIDTH);
    const status = this.addTreeText('', { x: 0, y: DETAIL_STATUS_Y }, DETAIL_WRAP_WIDTH);

    const { button } = this.addButton(
      this.translation.getTranslation('hangar.upgrade'),
      () => void this.handleUpgrade(this.selectedUpgrade),
      0,
    );
    button.y = DETAIL_BUTTON_Y;

    return { title, description, status, button };
  }

  private addTreeText(
    content: string,
    position: { x: number; y: number },
    maxWidth: number,
    fontSize = TEXT_FONT_SIZE,
  ): Text {
    const text = this.createFittedText(content, fontSize, maxWidth);
    text.position.set(position.x, position.y);
    this.addToContent(text);
    return text;
  }

  /** Centered text that shrinks (never wraps) so long names in any language stay inside their box. */
  private createFittedText(content: string, fontSize: number, maxWidth: number): Text {
    const text = new Text({
      text: content,
      style: { fontFamily: 'DefaultFont', fontSize, fill: TEXT_COLOR },
    });
    text.anchor.set(HALF, HALF);
    text.onRender = (): void => {
      text.scale.set(1);
      text.scale.set(Math.min(1, maxWidth / Math.max(1, text.width)));
    };
    return text;
  }

  private createShipSelectionSection(): void {
    const sectionTitle = new Text({
      text: this.translation.getTranslation('hangar.shipSelection'),
      style: {
        fontFamily: 'DefaultFont',
        fontSize: 11,
        fill: uiColors.accent,
      },
    });
    sectionTitle.anchor.set(HALF, HALF);
    sectionTitle.x = 0;
    sectionTitle.y = SHIP_SECTION_TITLE_Y;
    this.addToContent(sectionTitle);

    this.gameService.playerShipService.definitions.forEach((definition, index) => {
      const column = index % SHIP_CARDS_PER_ROW;
      const row = Math.floor(index / SHIP_CARDS_PER_ROW);
      const card = this.createShipCard(definition, {
        x: SHIP_CARD_START_X + column * (SHIP_CARD_WIDTH + SHIP_CARD_GAP),
        y: SHIP_CARD_Y + row * SHIP_CARD_ROW_STEP,
      });
      this.shipCards.push(card);
    });
  }

  private createShipCard(
    definition: PlayerShipDefinition,
    position: { x: number; y: number },
  ): ShipCard {
    const cardContainer = new Container();
    cardContainer.position.set(position.x, position.y);

    const bg = createTile(SHIP_CARD_WIDTH, SHIP_CARD_HEIGHT);
    bg.alpha = SHIP_CARD_ALPHA;
    cardContainer.addChild(bg);

    const textWidth = SHIP_CARD_WIDTH - SHIP_CARD_PADDING;
    const lines: [string, number][] = [
      [this.translation.getTranslation(definition.titleKey), SHIP_CARD_TITLE_Y],
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
      [`⚡${definition.energy}  💥${definition.shotPower}`, SHIP_CARD_STATS_Y],
    ];
    for (const [content, y] of lines) {
      const text = this.createFittedText(content, NODE_FONT_SIZE, textWidth);
      text.position.set(SHIP_CARD_INNER_HALF, y);
      cardContainer.addChild(text);
    }

    const status = this.createFittedText('', NODE_FONT_SIZE, textWidth);
    status.position.set(SHIP_CARD_INNER_HALF, SHIP_STATUS_Y);
    cardContainer.addChild(status);

    // the whole card selects the ship; the full-size action button below buys or activates it
    const button = new ButtonContainer(cardContainer);
    button.onPress.connect(() => {
      this.selectedShip = definition.type;
      this.updateShipCards();
    });
    this.addToContent(button);

    return { definition, background: bg, status };
  }

  private async handleShipClassAction(cls: PlayerShipClass): Promise<void> {
    await this.gameService.handleShipClassPurchase(cls);
    this.updateView();
  }

  private async handleUpgrade(type: ShipUpgradeType): Promise<void> {
    await this.gameService.handleUpgradePurchase(type);
    this.updateView();
  }

  private updateView(): void {
    this.updateShipCards();
    this.updateUpgradeView();
  }

  private updateShipCards(): void {
    const ships = this.gameService.playerShipService;
    const activeClass = ships.getSelectedClass();

    for (const card of this.shipCards) {
      const { type, cost } = card.definition;
      const isActive = type === activeClass;
      card.background.tint = isActive ? NODE_MAXED_COLOR : SHIP_CARD_COLOR;
      if (type === this.selectedShip) {
        card.background.tint = NODE_SELECTED_COLOR;
      }
      card.status.text = '';
      if (isActive) {
        card.status.text = this.translation.getTranslation('hangar.selected');
      } else if (!ships.isUnlocked(type)) {
        card.status.text = this.translation.getTranslation('hangar.buy', { cost });
      }
    }

    const { button, label } = this.shipAction;
    const definition = ships.getDefinition(this.selectedShip);
    this.shipDescription.text = this.translation.getTranslation(definition.descriptionKey);
    if (definition.type === activeClass) {
      label.text = this.translation.getTranslation('hangar.selected');
      button.enabled = false;
    } else if (ships.isUnlocked(definition.type)) {
      label.text = this.translation.getTranslation('hangar.select');
      button.enabled = true;
    } else {
      label.text = this.translation.getTranslation('hangar.buy', { cost: definition.cost });
      button.enabled = this.gameService.coins() >= definition.cost;
    }
    button.alpha = button.enabled ? 1 : DISABLED_BUTTON_ALPHA;
    Popup.fitLabel(this.shipAction);
  }

  private updateUpgradeView(): void {
    const upgrades = this.gameService.shipUpgrades;
    for (const [type, node] of this.treeNodes) {
      const level = upgrades.getLevel(type);
      const maxed = level >= node.definition.maxLevel;
      node.levelText.text = `${level} / ${node.definition.maxLevel}`;
      node.container.alpha = upgrades.isUnlocked(type) || level > 0 ? 1 : LOCKED_ALPHA;
      node.background.alpha = NODE_ALPHA;
      node.background.tint = maxed ? NODE_MAXED_COLOR : NODE_COLOR;
      if (type === this.selectedUpgrade) {
        node.background.tint = NODE_SELECTED_COLOR;
      }
    }

    const definition = upgrades.getDefinition(this.selectedUpgrade);
    const level = upgrades.getLevel(definition.type);
    this.detail.title.text = `${this.translation.getTranslation(definition.titleKey)} – ${this.translation.getTranslation('hangar.level', { level, max: definition.maxLevel })}`;
    this.detail.description.text = this.translation.getTranslation(definition.descriptionKey);

    const cost = upgrades.getUpgradeCost(definition.type);
    if (cost === null) {
      this.detail.status.text = this.translation.getTranslation('hangar.maxLevel');
      this.detail.button.enabled = false;
    } else if (!upgrades.isUnlocked(definition.type) && definition.requires) {
      this.detail.status.text = this.translation.getTranslation('hangar.requires', {
        name: this.translation.getTranslation(
          upgrades.getDefinition(definition.requires.type).titleKey,
        ),
        level: definition.requires.level,
      });
      this.detail.button.enabled = false;
    } else {
      const hasCoins = this.gameService.coins() >= cost;
      this.detail.status.text = this.translation.getTranslation(
        hasCoins ? 'hangar.cost' : 'hangar.costInsufficient',
        { cost },
      );
      this.detail.button.enabled = hasCoins;
    }
    this.detail.button.alpha = this.detail.button.enabled ? 1 : DISABLED_BUTTON_ALPHA;
  }
}
