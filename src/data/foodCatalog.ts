export type FoodCategory = 'drinks' | 'desserts' | 'meals';

export type FoodId =
  // 精品咖啡与特调热饮 (5)
  | 'coffee'
  | 'caramel_macchiato'
  | 'matcha_latte'
  | 'mulled_cocoa'
  | 'mulled_wine'
  // 手作甜点与烘焙 (6)
  | 'cake'
  | 'gingerbread'
  | 'caramel_pudding'
  | 'blueberry_pancake'
  | 'butter_croissant'
  | 'gingerbread_box'
  // 暖心简餐与主食 (5)
  | 'steak_pasta'
  | 'club_sandwich'
  | 'mushroom_soup'
  | 'teriyaki_rice'
  | 'french_toast'
  // 庭院篝火烤制小吃 & 平安夜限定 (3)
  | 'sweet_potato'
  | 'roasted_marshmallow'
  | 'peace_apple'
  // 元旦 & 除夕春节年夜饭限定 (7)
  | 'ny_hot_noodles'
  | 'ny_rice_cake'
  | 'cny_dumplings'
  | 'cny_steamed_fish'
  | 'cny_braised_meatballs'
  | 'cny_tangyuan'
  | 'cny_tangerines';

export interface FoodDef {
  id: FoodId;
  category: FoodCategory;
  name: string;
  icon: string;
  desc: string;
  seasonalTag?: string;
  isHot: boolean;
  /** Preferred table zone: drinks/meals prefer player seat; shared desserts prefer center */
  preferCenter?: boolean;
  craftStages: [string, string, string];
  craftSfx: 'drink' | 'bake' | 'cook';
  eatReactions: string[];
}

export const FOOD_CATALOG: FoodDef[] = [
  // === 1. 精品咖啡与特调热饮 ===
  {
    id: 'coffee',
    category: 'drinks',
    name: '意式热拿铁',
    icon: '☕',
    desc: '双份浓缩配丝滑微泡鲜奶，表面点缀温热心形拉花',
    isHot: true,
    craftStages: ['研磨深烘意式咖啡豆...', '9Bar 萃取金色浓缩油脂...', '蒸汽打发鲜奶倾倒心形拉花...'],
    craftSfx: 'drink',
    eatReactions: ['奶泡好绵密，拉花都舍不得破坏 ☕', '暖呼呼的意式拿铁太治愈了～', '咖啡香气萦绕在舌尖 ✨'],
  },
  {
    id: 'caramel_macchiato',
    category: 'drinks',
    name: '焦糖玛奇朵',
    icon: '🧋',
    desc: '香草鲜奶、浓缩分层与琥珀色海盐焦糖网格淋酱',
    isHot: true,
    craftStages: ['加热香草鲜奶打发云朵奶泡...', '缓缓注入意式浓缩形成分层...', '淋上琥珀色焦糖网格酱...'],
    craftSfx: 'drink',
    eatReactions: ['甜甜的焦糖配浓缩刚刚好！', '每一口都是温柔的焦糖奶香 💛', '像午后阳光一样暖融融的～'],
  },
  {
    id: 'matcha_latte',
    category: 'drinks',
    name: '宇治抹茶拿铁',
    icon: '🍵',
    desc: '清香现刷宇治抹茶与温柔热牛乳交织出的治愈奶绿',
    isHot: true,
    craftStages: ['茶筅细刷宇治抹茶出细腻茶沫...', '温热鲜奶打发丝绒奶泡...', '温柔融合出清雅奶绿分层...'],
    craftSfx: 'drink',
    eatReactions: ['微苦回甘的宇治抹茶太舒服了 🍵', '满口都是淡淡的茶香与奶香～', '喝一口整个人都静下来了 ✨'],
  },
  {
    id: 'mulled_cocoa',
    category: 'drinks',
    name: '棉花糖热可可',
    icon: '🍫',
    desc: '70%黑巧肉桂慢煮，铺满微焦棉花糖与红白拐杖糖',
    seasonalTag: '冬日热推',
    isHot: true,
    craftStages: ['慢火融化 70% 黑巧与热牛乳...', '投入肉桂棒轻柔搅拌出香...', '放上烤棉花糖与圣诞拐杖糖...'],
    craftSfx: 'drink',
    eatReactions: ['棉花糖在热可可里融化啦！🍫', '冬日里捧着这杯幸福感爆棚～', '浓郁丝滑的可可香太迷人了 ♡'],
  },
  {
    id: 'mulled_wine',
    category: 'drinks',
    name: '肉桂苹果热红酒',
    icon: '🍷',
    desc: '鲜切苹果、香橙片、肉桂八角小火慢炖的圣诞热饮',
    seasonalTag: '圣诞限定',
    isHot: true,
    craftStages: ['切好脆甜苹果与新鲜甜橙片...', '加入肉桂棒与八角小火慢炖...', '滤入暖杯点缀香橙片与迷迭香...'],
    craftSfx: 'drink',
    eatReactions: ['满屋子都是圣诞热红酒的果香 🎄', '微微暖意从手心一直传到心里～', '节日仪式感直接拉满！🍷'],
  },

  // === 2. 手作甜点与烘焙 ===
  {
    id: 'cake',
    category: 'desserts',
    name: '经典草莓奶油蛋糕',
    icon: '🍰',
    desc: '松软戚风胚夹心鲜甜草莓，厚涂轻盈动物淡奶油',
    isHot: false,
    preferCenter: true,
    craftStages: ['打发海绵蛋糕面糊并鲜切草莓...', '暖炉烘烤出蓬松金黄蛋糕胚...', '厚抹动物淡奶油点缀整颗草莓...'],
    craftSfx: 'bake',
    eatReactions: ['草莓酸甜多汁，奶油一点都不腻 🍓', '入口即化的幸福味道！', '和你一起分享蛋糕最甜啦 ♡'],
  },
  {
    id: 'gingerbread',
    category: 'desserts',
    name: '树桩巧克力蛋糕',
    icon: '🪵',
    desc: '法式圣诞可可蛋糕卷，轻撒糖霜白雪与冬青浆果',
    seasonalTag: '圣诞限定',
    isHot: false,
    preferCenter: true,
    craftStages: ['烘烤浓郁可可戚风卷入奶油...', '勾勒树皮纹路涂抹黑巧甘纳许...', '轻筛糖霜白雪点缀冬青小红果...'],
    craftSfx: 'bake',
    eatReactions: ['巧克力甘纳许超浓郁！🎄', '糖霜白雪像圣诞夜的初雪一样美 ❄️', '咬一口满嘴圣诞冬日甜香～'],
  },
  {
    id: 'caramel_pudding',
    category: 'desserts',
    name: '焦糖布丁',
    icon: '🍮',
    desc: '入口即化的嫩滑蛋奶布丁，淋上微苦回甘琥珀焦糖',
    isHot: false,
    craftStages: ['熬煮琥珀色微苦焦糖铺底...', '过滤细腻蛋奶液低温水浴烘烤...', '冰镇脱模缀上一片新鲜薄荷叶...'],
    craftSfx: 'bake',
    eatReactions: ['duang~ duang~ 超级嫩滑！🍮', '微苦焦糖配奶香布丁绝配～', '勺子轻轻一舀就化在嘴里啦 ✨'],
  },
  {
    id: 'blueberry_pancake',
    category: 'desserts',
    name: '蓝莓松饼',
    icon: '🥞',
    desc: '三层厚实舒芙蕾松饼，叠放黄油块、新鲜蓝莓与枫糖浆',
    isHot: true,
    preferCenter: true,
    craftStages: ['打发蓬松蛋白霜拌入松饼糊...', '平底锅小火煎出三层金黄厚松饼...', '摆上黄油块、蓝莓并淋满枫糖浆...'],
    craftSfx: 'bake',
    eatReactions: ['热松饼融化了咸黄油块，太香啦 🥞', '蓝莓爆汁配上枫糖浆超满足！', '软乎乎像吃了一口云朵 ☁️'],
  },
  {
    id: 'butter_croissant',
    category: 'desserts',
    name: '黄油可颂',
    icon: '🥐',
    desc: '现烤金黄蜂窝酥皮，撕开瞬间散发浓郁发酵黄油香',
    isHot: true,
    craftStages: ['整理层层起酥面团刷上全蛋液...', '送入暖炉 200℃ 烘烤至金黄酥脆...', '出炉散发浓郁法式黄油香气...'],
    craftSfx: 'bake',
    eatReactions: ['咔嚓！外皮酥到掉渣啦 🥐', '现烤黄油香简直无法抗拒～', '配拿铁简直是完美下午茶！'],
  },
  {
    id: 'gingerbread_box',
    category: 'desserts',
    name: '姜饼人饼干礼盒',
    icon: '🍪',
    desc: '暖木丝带盒里装满微笑姜饼人、糖霜星星与肉桂小饼',
    seasonalTag: '圣诞限定',
    isHot: false,
    preferCenter: true,
    craftStages: ['姜粉蜂蜜揉面压出姜饼人造型...', '低温慢烤出焦香酥脆圣诞饼干...', '细心画上糖霜笑脸装进丝带礼盒...'],
    craftSfx: 'bake',
    eatReactions: ['姜饼人的糖霜笑脸太可爱了 🍪', '肉桂与蜂蜜脆饼越嚼越香～', '一人一块刚刚好 🎄'],
  },

  // === 3. 暖心简餐与主食 ===
  {
    id: 'steak_pasta',
    category: 'meals',
    name: '温泉蛋牛排意面',
    icon: '🍝',
    desc: '嫩煎原切牛排、黑椒番茄意面与一戳就流心的温泉蛋',
    isHot: true,
    craftStages: ['黄油迷迭香煎香多汁牛排切条...', '弹牙意面与慢熬黑椒酱汁翻炒...', '摆盘放上流心温泉蛋撒欧芹碎...'],
    craftSfx: 'cook',
    eatReactions: ['戳破温泉蛋裹满每一根意面！🍝', '牛排鲜嫩多汁，黑椒香绝了～', '今天的大厨手艺满分！⭐'],
  },
  {
    id: 'club_sandwich',
    category: 'meals',
    name: '厚切三明治拼盘',
    icon: '🥪',
    desc: '焦脆烤吐司夹厚玉子烧、烟熏火腿、脆生菜与小番茄',
    isHot: false,
    preferCenter: true,
    craftStages: ['烤香厚吐司并煎出嫩滑厚玉子烧...', '层层叠放火腿、芝士与清脆生菜...', '对角切开搭配蜂蜜芥末与小番茄...'],
    craftSfx: 'cook',
    eatReactions: ['厚切截面超有食欲！🥪', '吐司酥脆，玉子烧嫩嫩的～', '清爽又管饱的治愈拼盘 ✨'],
  },
  {
    id: 'mushroom_soup',
    category: 'meals',
    name: '奶油蘑菇浓汤',
    icon: '🍲',
    desc: '口蘑与牛肝菌黄油炒香熬制浓汤，搭配烤蒜香法棍片',
    isHot: true,
    craftStages: ['黄油慢炒新鲜口蘑与洋葱出香...', '倒入淡奶油与高汤细火熬出浓稠...', '盛入暖瓷碗点缀欧芹与烤法棍片...'],
    craftSfx: 'cook',
    eatReactions: ['热腾腾的蘑菇浓汤好暖胃 🍲', '法棍片蘸浓汤香到停不下来！', '雨雪天喝这一碗太幸福了～'],
  },
  {
    id: 'teriyaki_rice',
    category: 'meals',
    name: '日式照烧鸡排饭',
    icon: '🍛',
    desc: '外焦里嫩的蜜汁照烧鸡腿排，配软糯米饭、溏心蛋与西兰花',
    isHot: true,
    craftStages: ['小火煎出脆皮多汁无骨鸡腿排...', '淋入秘制照烧汁大火收汁挂亮...', '铺在热米饭上搭配溏心蛋与时蔬...'],
    craftSfx: 'cook',
    eatReactions: ['照烧酱汁拌米饭太绝了！🍛', '鸡皮焦香里肉嫩滑多汁～', '每一口都超有家的烟火气 💛'],
  },
  {
    id: 'french_toast',
    category: 'meals',
    name: '法式吐司早午餐',
    icon: '🧇',
    desc: '蛋奶浸透厚吐司煎至焦糖金黄，配培根、莓果与暖枫糖',
    isHot: true,
    craftStages: ['厚切布里欧修浸满肉桂蛋奶液...', '黄油慢煎两面金黄鼓起柔软内芯...', '摆盘放上脆培根、莓果与糖粉...'],
    craftSfx: 'cook',
    eatReactions: ['外焦里嫩像布丁一样的吐司！✨', '咸甜交织的早午餐太惬意了～', '慢悠悠吃顿早午餐最治愈啦 ☀️'],
  },

  // === 4. 庭院篝火限定小吃 ===
  {
    id: 'sweet_potato',
    category: 'meals',
    name: '炭火烤红薯',
    icon: '🍠',
    desc: '露天篝火慢烤出焦香流蜜的黄金红薯，捧在手心超暖和',
    seasonalTag: '庭院篝火',
    isHot: true,
    craftStages: ['把饱满红薯埋进暖呼呼的篝火炭灰...', '小火慢烤散发出焦糖蜜薯香气...', '剥开热腾腾金黄流蜜薯肉...'],
    craftSfx: 'bake',
    eatReactions: ['掰开还在冒热气，甜丝丝的流蜜红薯太暖啦 🍠', '庭院烤红薯的焦香简直是冬日灵魂 🔥', '捧在手心暖到心坎里～ 💛'],
  },
  {
    id: 'roasted_marshmallow',
    category: 'desserts',
    name: '焦糖烤棉花糖',
    icon: '🍡',
    desc: '竹签串起白胖棉花糖在篝火上烤至外皮微焦金黄、内芯拉丝',
    seasonalTag: '庭院篝火',
    isHot: true,
    craftStages: ['竹签串好软乎乎的大颗棉花糖...', '贴近篝火微火轻轻转动炙烤...', '烤出金黄酥脆焦糖外壳与拉丝夹心...'],
    craftSfx: 'bake',
    eatReactions: ['外脆里软还会拉丝！烤棉花糖太幸福了 🍡', '淡淡炭火焦糖香配晚风刚刚好 ✨', '再烤一串一起分享吧～ ♡'],
  },
  {
    id: 'peace_apple',
    category: 'desserts',
    name: '平安夜红苹果',
    icon: '🍎',
    desc: '系着金色丝带的脆甜红富士平安果，平安夜限定甜蜜祝福',
    seasonalTag: '平安夜限定',
    isHot: false,
    preferCenter: true,
    craftStages: ['挑选一颗圆润红亮的平安夜苹果...', '清水轻拭擦出晶莹果皮光泽...', '系上暖金色祝福丝带装盘...'],
    craftSfx: 'bake',
    eatReactions: ['咔嚓好脆甜！平安夜平平安安 🍎❄️', '和你分吃一颗平安果，好运翻倍啦 ❤️❄️', '甜甜的果香伴着雪花飘落，太幸福了 ✨'],
  },

  // === 5. 元旦 & 除夕春节年夜饭限定 ===
  {
    id: 'ny_hot_noodles',
    category: 'meals',
    name: '跨年热汤面',
    icon: '🍜',
    desc: '清香高汤配顺滑长寿面、溏心蛋与翠绿青菜，跨年夜暖胃又长久',
    seasonalTag: '元旦限定',
    isHot: true,
    craftStages: ['慢熬金黄鲜香跨年骨汤...', '煮出顺滑不断的长寿热面条...', '码上溏心蛋、青菜与葱花出锅...'],
    craftSfx: 'cook',
    eatReactions: [
      '🍜 嗦一口跨年热汤面，新的一年顺顺利利！/ Mie hangat Tahun Baru, makin lancar!',
      '暖呼呼的热汤面太治愈了，岁岁常安康 ✨ / Hangat & nikmat di malam Tahun Baru!',
      '面条长长久久，好运也长长久久 💛 / Semoga rezeki & bahagia panjang selalu!',
    ],
  },
  {
    id: 'ny_rice_cake',
    category: 'desserts',
    name: '新春小年糕 (Kue Keranjang)',
    icon: '🥮',
    desc: '软糯焦糖香甜小年糕，寓意步步高升、年年甜甜蜜蜜',
    seasonalTag: '元旦限定',
    isHot: true,
    preferCenter: true,
    craftStages: ['细磨糯米粉调入琥珀红糖浆...', '小火蒸出软糯弹牙的黄金年糕...', '点缀红枣片装进暖金小瓷盘...'],
    craftSfx: 'bake',
    eatReactions: [
      '🥮 咬一口软糯小年糕，年年高升！/ Kue Keranjang manis, rezeki naik terus!',
      '焦糖红糖香气满满，超Q弹～ ✨ / Kenyal & manis sekali!',
      '新年吃年糕，好运步步高！💛 / Tahun baru makin tinggi berkahnya!',
    ],
  },
  {
    id: 'cny_dumplings',
    category: 'meals',
    name: '热腾腾的饺子 (Pangsit)',
    icon: '🥟',
    desc: '元宝造型手工水饺，热气腾腾配暖香蘸醋，除夕必吃招财进宝',
    seasonalTag: '年夜饭限定',
    isHot: true,
    preferCenter: true,
    craftStages: ['擀出圆润劲道的白嫩饺子皮...', '包进鲜美馅料捏出元宝花边...', '沸水翻滚煮出热腾腾的白胖饺子...'],
    craftSfx: 'cook',
    eatReactions: [
      '🥟 吃饺子，招财进宝！/ Makan pangsit, rezeki melimpah!',
      '热腾腾的元宝饺子咬下去一口爆汁！/ Pangsit hangat penuh berkah Imlek!',
      '哇！好像咬到了好运硬币饺子 ✨ / Wah, dapat pangsit paling hoki!',
    ],
  },
  {
    id: 'cny_steamed_fish',
    category: 'meals',
    name: '清蒸年年有余 (Ikan Kukus)',
    icon: '🐟',
    desc: '鲜嫩整条清蒸鱼淋上热油蒸鱼豉油与葱姜丝，寓意年年有余',
    seasonalTag: '年夜饭限定',
    isHot: true,
    preferCenter: true,
    craftStages: ['铺上姜片葱段将鲜鱼清蒸至嫩滑...', '淋入秘制鲜香蒸鱼豉油...', '浇上一勺滚烫葱油激出热气香气...'],
    craftSfx: 'cook',
    eatReactions: [
      '🐟 清蒸年年有余，岁岁丰足！/ Ikan kukus lezat, rezeki berlimpah setiap tahun!',
      '鱼肉鲜嫩冒着热气，太有年夜饭氛围啦 ✨ / Ikan kukus hangat khas makan malam Imlek!',
      '祝我们新的一年年年有余、大吉大利 🧧 / Semoga selalu berkecukupan di tahun baru!',
    ],
  },
  {
    id: 'cny_braised_meatballs',
    category: 'meals',
    name: '四喜红烧丸子 (Bakso Rebus)',
    icon: '🧆',
    desc: '酱色油亮的四喜红烧丸子配翠绿菜心，寓意团团圆圆、福禄寿喜',
    seasonalTag: '年夜饭限定',
    isHot: true,
    preferCenter: true,
    craftStages: ['细细摔打肉馅搓出圆润四喜丸子...', '文火慢焖让浓郁红烧酱汁入味...', '摆上青菜心淋上亮泽酱汁出锅...'],
    craftSfx: 'cook',
    eatReactions: [
      '🧆 吃四喜丸子，团团圆圆！/ Bakso hangat, berkumpul penuh kehangatan!',
      '酱香浓郁又软嫩多汁，幸福感拉满 💛 / Gurih lembut, nikmat sekali!',
      '福禄寿喜齐上门，新的一年红红火火！/ Empat berkah menyertai tahun barumu!',
    ],
  },
  {
    id: 'cny_tangyuan',
    category: 'desserts',
    name: '甜汤圆 (Wedang Ronde)',
    icon: '🍡',
    desc: '热气腾腾的桂花甜汤圆，黑芝麻与花生流心甜进心坎里',
    seasonalTag: '年夜饭限定',
    isHot: true,
    craftStages: ['揉好软糯糯米团包入香甜流心馅...', '清甜桂花姜糖水小火慢煮...', '盛入暖瓷碗撒上点点金桂花...'],
    craftSfx: 'bake',
    eatReactions: [
      '🍡 喝碗甜汤圆，团圆美满！/ Wedang ronde manis, hangat di hati!',
      '软糯流心一口爆香，太幸福啦 ✨ / Manis kenyal & menghangatkan malam Imlek!',
      '愿新的一年像汤圆一样甜甜蜜蜜 🏮 / Semoga tahun baru semanis ronde hangat!',
    ],
  },
  {
    id: 'cny_tangerines',
    category: 'desserts',
    name: '砂糖橘果盘 (Jeruk Mandarin)',
    icon: '🍊',
    desc: '金灿灿的砂糖橘与新春糖果果盘，点一下剥个橘子讨个大吉大利',
    seasonalTag: '新春果盘',
    isHot: false,
    preferCenter: true,
    craftStages: ['挑选圆润饱满的带叶蜜甜砂糖橘...', '整齐码进红金喜庆新春果盘...', '点缀几颗金箔新春酥糖讨好彩头...'],
    craftSfx: 'bake',
    eatReactions: [
      '🍊 吃个砂糖橘，大吉大利！/ Makan jeruk mandarin, semoga penuh hoki!',
      '清甜爆汁！剥橘子停不下来啦 ✨ / Segar manis sekali jeruk mandarinnya!',
      '橘香满满，把一整年的好运装进口袋 🧧 / Membawa hoki & rezeki manis!',
    ],
  },
];

const FOOD_MAP = new Map<FoodId, FoodDef>(FOOD_CATALOG.map((f) => [f.id, f]));

export function getFoodDef(id: FoodId): FoodDef {
  return FOOD_MAP.get(id) ?? FOOD_CATALOG[0];
}

export function getFoodsByCategory(category: FoodCategory): FoodDef[] {
  return FOOD_CATALOG.filter((f) => f.category === category);
}
