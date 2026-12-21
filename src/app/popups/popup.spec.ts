import { Container, Graphics } from 'pixi.js';
import { LabeledButton } from '../models/pixijs/labeled-button.model';
import { Popup } from './popup';

class TestPopup extends Popup {
  readonly button: LabeledButton;

  constructor() {
    super('Test');
    this.button = this.addButton('OK', () => undefined, 0);
  }
}

class GridPopup extends Popup {
  readonly left: LabeledButton;
  readonly right: LabeledButton;

  constructor() {
    super('Grid');
    this.left = this.addGridButton('A very long label that must shrink', () => undefined, { index: 0, column: 0, columns: 2 });
    this.right = this.addGridButton('B', () => undefined, { index: 0, column: 1, columns: 2 });
  }
}

function getPanel(popup: Popup): Graphics {
  return (popup.children[1] as Container).children[0] as Graphics;
}

describe('Popup', () => {
  it('shares the drawn panel and button between popups, so reopening adds no GPU buffers', () => {
    const first = new TestPopup();
    const second = new TestPopup();

    expect(getPanel(first).context).toBe(getPanel(second).context);
    const firstFace = first.button.button.children[0] as Container;
    const secondFace = second.button.button.children[0] as Container;
    expect((firstFace.children[1] as Graphics).context).toBe((secondFace.children[1] as Graphics).context);
  });

  it('ends the hover glow when a tap is released', () => {
    const { button } = new TestPopup().button;
    const glow = (button.children[0] as Container).children[0];

    button.onHover.emit();
    expect(glow.visible).toBeTrue();
    button.onUp.emit();
    expect(glow.visible).toBeFalse();
  });

  it('puts grid buttons side by side without overlap and fits their labels', () => {
    const { left, right } = new GridPopup();
    const leftBounds = left.button.getLocalBounds();
    const leftWidth = leftBounds.width * left.button.scale.x;

    expect(left.button.y).toBe(right.button.y);
    expect(left.button.x + leftWidth).toBeLessThan(right.button.x);
    expect(left.label.width * left.button.scale.x).toBeLessThan(leftWidth);
  });
});
