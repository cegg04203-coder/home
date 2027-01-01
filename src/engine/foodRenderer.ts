import type { FoodId } from '../data/foodCatalog';

/**
 * Crisp Hi-Bit pixel food renderer supporting both:
 * - Compact 2.5D tabletop / held-in-hand scale (scale = 1)
 * - Rich closeup 1st-person dining view scale (scale = 2.6..3.2)
 * AND 4 visual portion states: bitesLeft = 3 (full) -> 2 (half) -> 1 (last bite) -> 0 (empty plate/mug)!
 */
export function drawPixelFood(
  ctx: CanvasRenderingContext2D,
  item: FoodId,
  cx: number,
  cy: number,
  timeSec: number,
  options?: {
    bitesLeft?: number; // 0..3 (default 3)
    scale?: number;
    showPlaceSetting?: boolean; // placemat, coaster, cutlery
  }
): void {
  const bites = options?.bitesLeft ?? 3;
  const scale = options?.scale ?? 1;
  const showSetting = Boolean(options?.showPlaceSetting);

  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  ctx.scale(scale, scale);

  const isDrink =
    item === 'coffee' ||
    item === 'caramel_macchiato' ||
    item === 'matcha_latte' ||
    item === 'mulled_cocoa' ||
    item === 'mulled_wine';

  // Optional refined woven linen placemat / wooden coaster & silver cutlery
  if (showSetting) {
    if (isDrink) {
      // Wooden oak coaster
      ctx.fillStyle = '#6f4828';
      ctx.beginPath();
      ctx.ellipse(0, 5, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a67446';
      ctx.beginPath();
      ctx.ellipse(0, 4, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Woven cream placemat
      ctx.fillStyle = 'rgba(235, 220, 194, 0.88)';
      ctx.fillRect(-19, -5, 38, 16);
      ctx.strokeStyle = '#b9976d';
      ctx.lineWidth = 1;
      ctx.strokeRect(-18.5, -4.5, 37, 15);
      // Gleaming tiny silver fork (left) & knife/spoon (right)
      ctx.fillStyle = '#c8cfd6';
      ctx.fillRect(-16, -2, 2, 9);
      ctx.fillRect(-17, -3, 4, 2);
      ctx.fillRect(14, -3, 2, 10);
      ctx.fillStyle = '#eef3f7';
      ctx.fillRect(14, -3, 1, 5);
    }
  }

  if (isDrink) {
    drawDrinkItem(ctx, item, bites, timeSec);
  } else {
    drawDishItem(ctx, item, bites, timeSec);
  }

  ctx.restore();
}

function drawSteam(ctx: CanvasRenderingContext2D, timeSec: number, yStart: number, color = 'rgba(255, 250, 240, 0.72)'): void {
  const s1 = Math.sin(timeSec * 4.2) * 2;
  const s2 = Math.cos(timeSec * 3.8 + 1.2) * 2;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(-3 + s1), yStart, 2, 3);
  ctx.fillRect(Math.round(2 + s2), yStart - 4, 2, 3);
  ctx.fillRect(Math.round(-1 - s2 * 0.7), yStart - 8, 2, 2);
}

function drawDrinkItem(ctx: CanvasRenderingContext2D, item: FoodId, bites: number, timeSec: number): void {
  // Saucer
  ctx.fillStyle = '#4a301f';
  ctx.fillRect(-9, 2, 18, 4);
  ctx.fillStyle = '#f2e8d7';
  ctx.fillRect(-8, 3, 16, 2);

  // Mug / Glass silhouette
  const mugColors: Record<string, { body: string; rim: string; liquid: string; top: string }> = {
    coffee: { body: '#faf2e4', rim: '#e4d5bc', liquid: '#7c4827', top: '#fff7ea' },
    caramel_macchiato: { body: '#f7efe1', rim: '#dfcca8', liquid: '#b8763e', top: '#fff9ef' },
    matcha_latte: { body: '#f2f4ec', rim: '#d2dcc8', liquid: '#75a163', top: '#e9f2e1' },
    mulled_cocoa: { body: '#c44643', rim: '#f4d178', liquid: '#5b301c', top: '#fff9ee' },
    mulled_wine: { body: '#e5eef5', rim: '#f2d9b8', liquid: '#8c2230', top: '#c43e48' },
  };
  const pal = mugColors[item] ?? mugColors.coffee;

  // Mug outline & fill
  ctx.fillStyle = '#3a241b';
  ctx.fillRect(-7, -9, 14, 12);
  ctx.fillStyle = pal.body;
  ctx.fillRect(-6, -8, 12, 10);
  // Handle
  ctx.fillStyle = '#3a241b';
  ctx.fillRect(6, -6, 4, 6);
  ctx.fillStyle = pal.body;
  ctx.fillRect(6, -5, 2, 4);

  // Decorative mug stripe
  ctx.fillStyle = pal.rim;
  ctx.fillRect(-6, -2, 12, 2);

  if (bites === 0) {
    // Empty cup interior with subtle foam ring
    ctx.fillStyle = '#dfd4c3';
    ctx.fillRect(-5, -8, 10, 2);
    ctx.fillStyle = '#b49a7c';
    ctx.fillRect(-3, -8, 6, 1);
    return;
  }

  // Liquid level drops visibly as player sips (3 -> full, 2 -> mid, 1 -> low)
  const drop = bites === 3 ? 0 : bites === 2 ? 2 : 4;
  ctx.fillStyle = pal.liquid;
  ctx.fillRect(-5, -8 + drop, 10, Math.max(2, 5 - drop));

  // Signature drink toppings!
  if (item === 'coffee' && bites >= 2) {
    // Cute tiny cream heart latte art
    ctx.fillStyle = '#fff9f0';
    ctx.fillRect(-3, -8 + drop, 2, 1);
    ctx.fillRect(1, -8 + drop, 2, 1);
    ctx.fillRect(-2, -7 + drop, 4, 1);
  } else if (item === 'caramel_macchiato' && bites >= 2) {
    ctx.fillStyle = pal.top;
    ctx.fillRect(-5, -9 + drop, 10, 2);
    ctx.fillStyle = '#c87328'; // caramel drizzle
    ctx.fillRect(-4, -9 + drop, 8, 1);
  } else if (item === 'matcha_latte' && bites >= 2) {
    ctx.fillStyle = pal.top;
    ctx.fillRect(-5, -9 + drop, 10, 2);
    ctx.fillStyle = '#5a8c4a'; // matcha powder dusting
    ctx.fillRect(-2, -9 + drop, 4, 1);
  } else if (item === 'mulled_cocoa') {
    if (bites >= 2) {
      ctx.fillStyle = '#fffaf0'; // marshmallow dome
      ctx.fillRect(-4, -11 + drop, 8, 3);
    }
    // Red-white candy cane!
    ctx.fillStyle = '#e04e4e';
    ctx.fillRect(2, -14 + drop, 2, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, -12 + drop, 2, 2);
  } else if (item === 'mulled_wine') {
    // Orange slice + cinnamon stick!
    ctx.fillStyle = '#f29a38';
    ctx.fillRect(-4, -10 + drop, 5, 3);
    ctx.fillStyle = '#7d4423';
    ctx.fillRect(2, -13 + drop, 2, 6);
  }

  drawSteam(ctx, timeSec, -14 + drop);
}

function drawDishItem(ctx: CanvasRenderingContext2D, item: FoodId, bites: number, timeSec: number): void {
  const isBowl =
    item === 'mushroom_soup' ||
    item === 'teriyaki_rice' ||
    item === 'ny_hot_noodles' ||
    item === 'cny_tangyuan';
  const isBox = item === 'gingerbread_box';

  if (isBox) {
    // Warm wooden Christmas cookie gift box
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-11, -6, 22, 11);
    ctx.fillStyle = '#b47a46';
    ctx.fillRect(-10, -5, 20, 9);
    ctx.fillStyle = '#f7ebd4';
    ctx.fillRect(-9, -4, 18, 7);
    if (bites > 0) {
      // Cute mini gingerbread cookies inside (3 -> 3 cookies, 2 -> 2, 1 -> 1)
      const positions = [-6, 0, 5];
      for (let i = 0; i < bites; i++) {
        const px = positions[i];
        ctx.fillStyle = '#a46032';
        ctx.fillRect(px - 2, -3, 4, 5);
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(px - 1, -2, 2, 1);
      }
    }
    // Red gift ribbon on front rim
    ctx.fillStyle = '#cc4747';
    ctx.fillRect(-10, 2, 20, 2);
    return;
  }

  if (isBowl) {
    // Warm ceramic bowl
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-11, -5, 22, 10);
    const bowlBody =
      item === 'teriyaki_rice'
        ? '#433834'
        : item === 'ny_hot_noodles' || item === 'cny_tangyuan'
          ? '#c83a34'
          : '#f8f0e2';
    const bowlStripe =
      item === 'teriyaki_rice'
        ? '#b84238'
        : item === 'ny_hot_noodles' || item === 'cny_tangyuan'
          ? '#f5cb5c'
          : '#dfd2bc';
    ctx.fillStyle = bowlBody;
    ctx.fillRect(-10, -4, 20, 8);
    ctx.fillStyle = bowlStripe;
    ctx.fillRect(-10, 1, 20, 2);
  } else {
    // Classic ceramic dinner/dessert plate
    ctx.fillStyle = '#3a241b';
    ctx.beginPath();
    ctx.ellipse(0, 1, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbf6eb';
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 11.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d9ccb6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 8.5, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Empty plate/bowl with tiny crumbs when bites === 0!
  if (bites === 0) {
    ctx.fillStyle = '#c8aa82';
    ctx.fillRect(-3, 0, 2, 1);
    ctx.fillRect(2, -1, 2, 1);
    ctx.fillRect(0, 1, 1, 1);
    return;
  }

  // Portion width shrinks smoothly as player takes bites (3=full, 2=two-thirds, 1=last bite!)
  const wScale = bites === 3 ? 1 : bites === 2 ? 0.68 : 0.4;
  ctx.save();
  ctx.scale(wScale, 1);

  switch (item) {
    case 'cake': {
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-7, -9, 14, 10);
      ctx.fillStyle = '#f6d68f';
      ctx.fillRect(-6, -8, 12, 8);
      ctx.fillStyle = '#fffaf2';
      ctx.fillRect(-6, -8, 12, 3);
      ctx.fillStyle = '#e85f6b';
      ctx.fillRect(-6, -4, 12, 2);
      ctx.fillRect(-2, -11, 4, 3); // top strawberry
      break;
    }
    case 'gingerbread': {
      // Yule log chocolate cake with snow & holly berry
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-8, -8, 16, 9);
      ctx.fillStyle = '#703f24';
      ctx.fillRect(-7, -7, 14, 7);
      ctx.fillStyle = '#fffaf2';
      ctx.fillRect(-7, -8, 14, 3);
      ctx.fillStyle = '#467d50';
      ctx.fillRect(-3, -10, 6, 2);
      ctx.fillStyle = '#e04c4c';
      ctx.fillRect(-1, -11, 3, 2);
      break;
    }
    case 'caramel_pudding': {
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-6, -8, 12, 9);
      ctx.fillStyle = '#fce397';
      ctx.fillRect(-5, -7, 10, 7);
      ctx.fillStyle = '#994c1d'; // dark amber caramel top
      ctx.fillRect(-5, -8, 10, 3);
      ctx.fillRect(-6, -5, 2, 2); // drip
      ctx.fillStyle = '#5c9658'; // mint leaf
      ctx.fillRect(1, -10, 3, 2);
      break;
    }
    case 'blueberry_pancake': {
      // 3 stacked golden fluffy pancakes + butter pat + blueberries
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-8, -9, 16, 10);
      ctx.fillStyle = '#d99143';
      ctx.fillRect(-7, -3, 14, 3);
      ctx.fillStyle = '#e5a454';
      ctx.fillRect(-7, -6, 14, 3);
      ctx.fillStyle = '#efb869';
      ctx.fillRect(-7, -9, 14, 3);
      ctx.fillStyle = '#fff2a6'; // butter pat
      ctx.fillRect(-2, -11, 4, 2);
      ctx.fillStyle = '#435899'; // blueberries
      ctx.fillRect(-5, -10, 2, 2);
      ctx.fillRect(3, -10, 2, 2);
      drawSteam(ctx, timeSec, -15);
      break;
    }
    case 'butter_croissant': {
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-9, -6, 18, 7);
      ctx.fillStyle = '#d98c38';
      ctx.fillRect(-8, -5, 16, 5);
      ctx.fillStyle = '#f2b863';
      ctx.fillRect(-5, -6, 10, 3);
      ctx.fillStyle = '#a86022';
      ctx.fillRect(-4, -5, 1, 4);
      ctx.fillRect(3, -5, 1, 4);
      drawSteam(ctx, timeSec, -12);
      break;
    }
    case 'steak_pasta': {
      // Golden pasta nest + sliced seared steak + runny onsen egg!
      ctx.fillStyle = '#e5b557';
      ctx.fillRect(-8, -6, 16, 7);
      ctx.fillStyle = '#c45b3e'; // savory sauce
      ctx.fillRect(-7, -5, 14, 4);
      ctx.fillStyle = '#6e3722'; // seared steak strips
      ctx.fillRect(-7, -7, 8, 4);
      ctx.fillStyle = '#9e4c36';
      ctx.fillRect(-6, -6, 6, 2);
      ctx.fillStyle = '#fffdf8'; // onsen egg white
      ctx.fillRect(1, -8, 6, 5);
      ctx.fillStyle = '#f5a623'; // golden yolk
      ctx.fillRect(3, -7, 3, 3);
      drawSteam(ctx, timeSec, -14);
      break;
    }
    case 'club_sandwich': {
      // Two stacked diagonal sandwich triangles
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-9, -8, 18, 9);
      ctx.fillStyle = '#e8c488'; // toasted bread
      ctx.fillRect(-8, -7, 16, 7);
      ctx.fillStyle = '#6da35b'; // crisp lettuce
      ctx.fillRect(-8, -5, 16, 2);
      ctx.fillStyle = '#f7d560'; // tamago egg
      ctx.fillRect(-8, -3, 16, 2);
      ctx.fillStyle = '#d9534f'; // tomato cherry
      ctx.fillRect(6, -1, 3, 3);
      break;
    }
    case 'mushroom_soup': {
      ctx.fillStyle = '#efe0c2'; // creamy soup
      ctx.fillRect(-8, -4, 16, 4);
      ctx.fillStyle = '#a47d58'; // mushroom slices
      ctx.fillRect(-4, -3, 3, 2);
      ctx.fillRect(2, -4, 3, 2);
      ctx.fillStyle = '#5a8f4e'; // parsley
      ctx.fillRect(-1, -3, 2, 1);
      ctx.fillStyle = '#d99e57'; // toasted baguette crouton on rim
      ctx.fillRect(5, -6, 6, 3);
      drawSteam(ctx, timeSec, -12);
      break;
    }
    case 'teriyaki_rice': {
      ctx.fillStyle = '#fffaf0'; // steamed rice
      ctx.fillRect(-8, -4, 16, 4);
      ctx.fillStyle = '#8a4320'; // glossy teriyaki chicken
      ctx.fillRect(-7, -7, 11, 5);
      ctx.fillStyle = '#c46f35';
      ctx.fillRect(-6, -6, 9, 2);
      ctx.fillStyle = '#588c4b'; // broccoli
      ctx.fillRect(4, -6, 4, 3);
      ctx.fillStyle = '#f5b038'; // soft egg
      ctx.fillRect(2, -4, 4, 3);
      drawSteam(ctx, timeSec, -13);
      break;
    }
    case 'french_toast': {
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-8, -8, 16, 9);
      ctx.fillStyle = '#d89344'; // golden thick brioche
      ctx.fillRect(-7, -7, 14, 7);
      ctx.fillStyle = '#f4c572';
      ctx.fillRect(-6, -6, 12, 4);
      ctx.fillStyle = '#fff5b5'; // melting butter
      ctx.fillRect(-2, -9, 4, 2);
      ctx.fillStyle = '#b8423e'; // crispy bacon & berries
      ctx.fillRect(4, -4, 5, 3);
      ctx.fillRect(-6, -9, 3, 2);
      drawSteam(ctx, timeSec, -14);
      break;
    }
    case 'sweet_potato': {
      // Split-open roasted golden sweet potato with steaming caramelized flesh
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-10, -7, 20, 9);
      ctx.fillStyle = '#7a343b'; // roasted purplish-brown skin
      ctx.fillRect(-9, -6, 18, 7);
      ctx.fillStyle = '#f3b23b'; // bright honey-gold flesh exposed in middle
      ctx.fillRect(-5, -6, 10, 6);
      ctx.fillStyle = '#ffe378';
      ctx.fillRect(-3, -5, 6, 3);
      drawSteam(ctx, timeSec, -13);
      break;
    }
    case 'roasted_marshmallow': {
      // Wooden bamboo skewer + two plump toasted golden-brown marshmallows
      ctx.fillStyle = '#8b5e34';
      ctx.fillRect(-12, -2, 24, 2);
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-7, -8, 7, 8);
      ctx.fillRect(1, -8, 7, 8);
      ctx.fillStyle = '#fff9ee';
      ctx.fillRect(-6, -7, 5, 6);
      ctx.fillRect(2, -7, 5, 6);
      ctx.fillStyle = '#d9984c'; // toasted caramelized crust
      ctx.fillRect(-6, -7, 5, 2);
      ctx.fillRect(2, -7, 5, 2);
      drawSteam(ctx, timeSec, -13);
      break;
    }
    case 'peace_apple': {
      // Glossy ruby Christmas Eve Peace Apple with golden ribbon bow & pixel leaf!
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-7, -9, 14, 11);
      ctx.fillStyle = '#c83439';
      ctx.fillRect(-6, -8, 12, 9);
      ctx.fillStyle = '#e85252';
      ctx.fillRect(-5, -7, 5, 5);
      ctx.fillStyle = '#fff2df'; // glossy pixel highlight
      ctx.fillRect(-4, -6, 2, 2);
      // Stem & pine leaf
      ctx.fillStyle = '#5e391e';
      ctx.fillRect(-1, -12, 2, 4);
      ctx.fillStyle = '#589c59';
      ctx.fillRect(1, -12, 4, 2);
      // Festive gold ribbon bow around apple waist
      ctx.fillStyle = '#f5cb5c';
      ctx.fillRect(-6, -3, 12, 2);
      ctx.fillRect(-2, -4, 4, 4);
      break;
    }
    case 'ny_hot_noodles': {
      // Golden steaming New Year longevity noodles with soft egg & bok choy
      ctx.fillStyle = '#e5a94c'; // savory broth
      ctx.fillRect(-9, -4, 18, 4);
      ctx.fillStyle = '#fff0b8'; // golden noodle strands
      ctx.fillRect(-8, -5, 11, 3);
      ctx.fillStyle = '#f2d479';
      ctx.fillRect(-7, -3, 9, 2);
      // Soft-boiled egg half
      ctx.fillStyle = '#fffaf2';
      ctx.fillRect(2, -7, 6, 4);
      ctx.fillStyle = '#f29f24';
      ctx.fillRect(4, -6, 3, 2);
      // Crisp bok choy & scallion bits
      ctx.fillStyle = '#5c9c4e';
      ctx.fillRect(-8, -7, 5, 3);
      ctx.fillStyle = '#80c266';
      ctx.fillRect(-3, -6, 2, 1);
      drawSteam(ctx, timeSec, -13);
      break;
    }
    case 'ny_rice_cake': {
      // Glossy amber-caramel Kue Keranjang (New Year rice cake) on red lucky paper
      ctx.fillStyle = '#c83a34'; // festive red coaster sheet
      ctx.fillRect(-9, -2, 18, 4);
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-7, -8, 14, 8);
      ctx.fillStyle = '#c4742d'; // caramel glutinous cake body
      ctx.fillRect(-6, -7, 12, 6);
      ctx.fillStyle = '#e09544'; // glossy top glaze
      ctx.fillRect(-5, -7, 10, 3);
      ctx.fillStyle = '#fff0c8'; // highlight
      ctx.fillRect(-4, -6, 4, 1);
      // Tiny red jujube garnish on top
      ctx.fillStyle = '#a82c2c';
      ctx.fillRect(-1, -9, 3, 2);
      drawSteam(ctx, timeSec, -14);
      break;
    }
    case 'cny_dumplings': {
      // Plump golden-white crescent Jiaozi dumplings + tiny soy-vinegar saucer
      const dSpots: Array<[number, number]> = [
        [-6, -4],
        [0, -5],
        [5, -4],
        [-3, -2],
        [3, -2],
      ];
      for (const [dx, dy] of dSpots) {
        ctx.fillStyle = '#3a241b';
        ctx.fillRect(dx - 3, dy - 3, 7, 5);
        ctx.fillStyle = '#fff7e4';
        ctx.fillRect(dx - 2, dy - 2, 5, 3);
        ctx.fillStyle = '#edd8b0';
        ctx.fillRect(dx - 2, dy, 5, 1);
      }
      // Mini soy sauce dipping dish on corner
      ctx.fillStyle = '#c83a34';
      ctx.fillRect(7, -1, 4, 3);
      ctx.fillStyle = '#472116';
      ctx.fillRect(8, 0, 2, 1);
      drawSteam(ctx, timeSec, -13);
      break;
    }
    case 'cny_steamed_fish': {
      // Whole steamed fish on platter with soy glaze, ginger & bright scallion shreds
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-11, -6, 22, 8);
      // Tail fin
      ctx.fillStyle = '#b98b5b';
      ctx.fillRect(8, -7, 4, 7);
      // Fish body
      ctx.fillStyle = '#dfd8cc';
      ctx.fillRect(-9, -5, 18, 6);
      ctx.fillStyle = '#f5f0e4';
      ctx.fillRect(-7, -4, 13, 3);
      // Soy glaze pool
      ctx.fillStyle = '#7a3f1e';
      ctx.fillRect(-8, 0, 16, 2);
      // Eye & crimson chili + green scallion strips
      ctx.fillStyle = '#2b1b14';
      ctx.fillRect(-8, -4, 2, 2);
      ctx.fillStyle = '#5da84e';
      ctx.fillRect(-4, -6, 7, 2);
      ctx.fillStyle = '#e0483c';
      ctx.fillRect(-1, -6, 2, 2);
      drawSteam(ctx, timeSec, -14, 'rgba(255, 250, 236, 0.85)');
      break;
    }
    case 'cny_braised_meatballs': {
      // Four glossy braised Four-Joy meatballs (四喜丸子) on crisp bok choy leaves
      ctx.fillStyle = '#4d8c45';
      ctx.fillRect(-9, -2, 18, 4);
      const balls: Array<[number, number]> = [
        [-5, -5],
        [1, -5],
        [-2, -8],
        [4, -3],
      ];
      for (const [bx, by] of balls) {
        ctx.fillStyle = '#3a241b';
        ctx.fillRect(bx - 3, by - 3, 6, 6);
        ctx.fillStyle = '#8f3b22';
        ctx.fillRect(bx - 2, by - 2, 4, 4);
        ctx.fillStyle = '#c4633a'; // caramelized glaze shine
        ctx.fillRect(bx - 1, by - 2, 2, 1);
      }
      drawSteam(ctx, timeSec, -15);
      break;
    }
    case 'cny_tangyuan': {
      // Sweet osmanthus syrup bowl with plump white & pink Tangyuan rice balls
      ctx.fillStyle = '#f2d9a0'; // warm sweet ginger-osmanthus broth
      ctx.fillRect(-9, -4, 18, 4);
      const balls: Array<[number, number, string]> = [
        [-5, -5, '#fffaf2'],
        [0, -6, '#ffd2dc'],
        [5, -5, '#fffaf2'],
        [-1, -3, '#ffe7a6'],
      ];
      for (const [bx, by, col] of balls) {
        ctx.fillStyle = '#3a241b';
        ctx.fillRect(bx - 3, by - 2, 6, 5);
        ctx.fillStyle = col;
        ctx.fillRect(bx - 2, by - 1, 4, 3);
      }
      // Golden osmanthus petals
      ctx.fillStyle = '#f5b82e';
      ctx.fillRect(-3, -4, 1, 1);
      ctx.fillRect(3, -5, 1, 1);
      drawSteam(ctx, timeSec, -13);
      break;
    }
    case 'cny_tangerines': {
      // Festive red-gold tray piled with bright mandarin oranges & tiny green leaves
      ctx.fillStyle = '#b82e2a';
      ctx.fillRect(-10, -2, 20, 4);
      ctx.fillStyle = '#f5cb5c';
      ctx.fillRect(-10, 1, 20, 1);
      const oranges: Array<[number, number]> = [
        [-6, -4],
        [0, -4],
        [6, -4],
        [-3, -7],
        [3, -7],
      ];
      for (const [ox, oy] of oranges) {
        ctx.fillStyle = '#3a241b';
        ctx.fillRect(ox - 3, oy - 3, 6, 5);
        ctx.fillStyle = '#f28724';
        ctx.fillRect(ox - 2, oy - 2, 4, 3);
        ctx.fillStyle = '#ffbc52';
        ctx.fillRect(ox - 1, oy - 2, 2, 1);
      }
      // Fresh green citrus leaves
      ctx.fillStyle = '#4f9946';
      ctx.fillRect(-2, -11, 4, 2);
      ctx.fillRect(4, -10, 3, 2);
      break;
    }
  }

  ctx.restore();
}
