import { describe, expect, it } from 'vitest';
import { playfieldSize, portraitIndoorLayout } from '../src/ui/playfield-viewport';

describe('indoor playfield', () => {
  it('keeps the full width and leaves eight pixels before the hotbar', () => {
    expect(playfieldSize(1280, 800, true, 668)).toEqual({ width: 1280, height: 660 });
    expect(playfieldSize(390, 844, true, 560)).toEqual({ width: 390, height: 552 });
    expect(playfieldSize(844, 390, true, 320)).toEqual({ width: 844, height: 312 });
  });

  it('restores the entire viewport outdoors without changing its width', () => {
    expect(playfieldSize(390, 844, false, 560)).toEqual({ width: 390, height: 844 });
  });

  it('rounds inward and keeps a valid canvas on very small viewports', () => {
    expect(playfieldSize(320, 568, true, 300.8)).toEqual({ width: 320, height: 292 });
    expect(playfieldSize(320, 40, true, -12)).toEqual({ width: 320, height: 1 });
    expect(playfieldSize(320, 568, true, 600)).toEqual({ width: 320, height: 568 });
  });
});

describe('portrait touch indoor camera', () => {
  it.each([[320,568,523,169,334,14],[375,667,604,169,433,12],[390,844,781,169,610,12],[430,932,869,169,698,12]])(
    'reserves the HUD and controls on %i x %i', (width,height,bar,header,controls,tiles) => {
      const result = portraitIndoorLayout(width,height,true,true,bar,header,controls);
      expect(result).toEqual({width,top:header+8,height:controls-header-16,tilesAcross:tiles});
    });
  it('preserves the existing desktop, landscape and mouse cameras', () => {
    expect(portraitIndoorLayout(1280,800,false,true,781,169,610)).toEqual({width:1280,height:800,top:0,tilesAcross:26});
    expect(portraitIndoorLayout(390,844,false,false,781,169,610)).toEqual({width:390,height:844,top:0,tilesAcross:26});
    expect(portraitIndoorLayout(844,390,false,true,339,169,182)).toEqual({width:844,height:390,top:0,tilesAcross:26});
    expect(portraitIndoorLayout(390,844,true,false,781,169,610)).toEqual({width:390,height:773,top:0,tilesAcross:26});
    expect(portraitIndoorLayout(844,390,true,true,339,169,182)).toEqual({width:844,height:331,top:0,tilesAcross:26});
  });
  it('keeps the railway camera at the choreography width on portrait touch screens', () => {
    expect(portraitIndoorLayout(390,844,true,true,781,169,610,true)).toEqual({width:390,height:773,top:0,tilesAcross:26});
    expect(portraitIndoorLayout(390,844,false,true,781,169,610,true)).toEqual({width:390,height:844,top:0,tilesAcross:26});
  });
  it('retains a usable camera when the available corridor is very short', () => {
    expect(portraitIndoorLayout(320,400,true,true,350,170,250)).toEqual({width:320,height:342,top:0,tilesAcross:16});
  });
  it.each([[320,568],[390,844],[430,932]])('shows readable outdoor signs on %i x %i without cropping the map canvas', (width,height) => {
    expect(portraitIndoorLayout(width,height,false,true,height-63,169,height-234)).toEqual({width,height,top:0,tilesAcross:16});
  });
});
