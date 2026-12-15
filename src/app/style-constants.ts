import { TextStyle } from 'pixi.js';

export const icons = {
  coin: '\uf51e',
  points: '\uf54c',
  life: '\uf004',
  level: '\uf188',
  pause: '\uf04c',
  base: '\uf57d',
};

export const textStyle = new TextStyle({
  fontFamily: 'Arial',
  fontSize: 12,
  fontStyle: 'normal',
  fontWeight: 'bold',
  fill: '#ffffff',
  stroke: {
    color: '#4a1850',
    width: 2,
  },
  align: 'right',
});

export const fontAwesomeStyle = new TextStyle({
  fontFamily: 'Font Awesome 6 Free', // solid/regular
  fontWeight: '900', // 900 for solid, 400 for regular/brands
  fontSize: 10, // any size you like
  fill: 0xffffff,
});

/** Hit points over enemies and meteors; drawn as BitmapText, so all labels share one glyph texture and batch. */
export const energyLabelStyle = new TextStyle({
  fontFamily: 'Arial',
  fontSize: 12,
  fontWeight: 'bold',
  fill: 0xffffff,
  stroke: {
    color: 0x000000,
    width: 3,
  },
  align: 'center',
});

/** Sci-fi menu theme: dark glass panels with cyan edges, shared by every popup so all screens match the radio banner. */
export const uiColors = {
  white: 0xffffff,
  text: 0xdce8ff,
  muted: 0x8ea3c7,
  accent: 0x3ad7ff,
  gold: 0xffc94a,
  success: 0x5ee08a,
  danger: 0xff5a6a,
  backdrop: 0x030612,
  panelTop: 0x16223f,
  panelBottom: 0x070b19,
  header: 0x15315f,
  buttonTop: 0x2b7fe3,
  buttonBottom: 0x113a87,
  buttonEdge: 0x8fe9ff,
  primaryTop: 0xffc14a,
  primaryBottom: 0xd9620f,
  primaryEdge: 0xffe6a0,
  tile: 0x1b2a4d,
  tileSelected: 0x2c66c4,
  tileDone: 0x1d6b4b,
};
