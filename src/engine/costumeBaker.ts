import type {
  BottomId,
  CharacterId,
  CostumeId,
  HatId,
  OutfitParts,
  ShoesId,
  TopId,
} from '../types';

export type TopPattern =
  | 'hoodie'
  | 'knit'
  | 'academy'
  | 'pajama'
  | 'coat'
  | 'bathrobe'
  | 'batik'
  | 'neo_chinese'
  | 'gym_sport'
  | 'retro_college'
  | 'raincoat'
  | 'kigurumi'
  | 'island_resort'
  | 'trench'
  | 'ny_sweater'
  | 'ny_festive'
  | 'cny_padded'
  | 'cny_vest';

export interface HatDef {
  id: HatId;
  name: string;
  icon: string;
  tag: string;
  desc: string;
  swatch: [string, string];
}

export interface TopDef {
  id: TopId;
  name: string;
  tag: string;
  desc: string;
  swatch: [string, string];
  top: [number, number, number];
  inner: [number, number, number];
  accent: [number, number, number];
  pattern: TopPattern;
}

export interface BottomDef {
  id: BottomId;
  name: string;
  tag: string;
  desc: string;
  swatch: [string, string];
  color: [number, number, number];
  accent: [number, number, number];
  pattern?: 'solid' | 'plaid' | 'stripe' | 'shorts' | 'robe';
}

export interface ShoesDef {
  id: ShoesId;
  name: string;
  tag: string;
  desc: string;
  swatch: [string, string, string];
  upper: [number, number, number];
  sole: [number, number, number];
  accent: [number, number, number];
  style: 'low' | 'high' | 'runner' | 'boot' | 'slipper' | 'sandal';
}

export interface CostumeDef {
  id: CostumeId;
  name: string;
  tag: string;
  desc: string;
  swatch: [string, string, string];
  parts: OutfitParts;
}

export const HAT_CATALOG: HatDef[] = [
  { id: 'none', name: '无帽子', icon: '✨', tag: '原发型', desc: '展示角色原本的自然发型', swatch: ['#e8d8c4', '#c9b296'] },
  { id: 'straw_hat', name: '海岛度假草帽', icon: '👒', tag: '度假', desc: '宽檐编织草帽配珊瑚橘丝带，海风气息拉满', swatch: ['#e6c57a', '#e06448'] },
  { id: 'beret', name: '复古侦探贝雷帽', icon: '🎩', tag: '复古', desc: '深驼毛呢贝雷帽，文艺又带点推理气场', swatch: ['#7d583c', '#4a3222'] },
  { id: 'baseball_cap', name: '经典棒球帽', icon: '🧢', tag: '街头', desc: '藏青微弯檐棒球帽，百搭潮流单品', swatch: ['#38527a', '#f5ede0'] },
  { id: 'beanie', name: '暖棕针织冷帽', icon: '🧶', tag: '温暖', desc: '松软罗纹焦糖毛线帽，秋冬氛围感满分', swatch: ['#b86d42', '#e8c49a'] },
  { id: 'bucket_hat', name: '奶油渔夫帽', icon: '🪣', tag: '休闲', desc: '柔和燕麦奶油色纯棉渔夫帽，温柔减龄', swatch: ['#f2e6cf', '#c4ae8c'] },
  { id: 'sport_headband', name: '运动导汗发带', icon: '🏃', tag: '4F 健身', desc: '炭黑荧光绿运动发带，呼应 4F 健身房', swatch: ['#2a3038', '#a8f03a'] },
  { id: 'bear_hood', name: '软萌小熊耳帽', icon: '🧸', tag: '萌趣', desc: '毛茸茸焦糖小熊圆耳帽，软萌治愈', swatch: ['#b57b4a', '#f2d3b1'] },
  { id: 'dino_hood', name: '抹茶恐龙连帽', icon: '🦖', tag: '萌趣', desc: '带小背刺的抹茶绿恐龙绒帽，俏皮可爱', swatch: ['#6da368', '#f0cf5b'] },
  { id: 'ny_gold_hairpin', name: '金色新年发夹', icon: '✨', tag: '2027 限定', desc: '暖金小星芒与朱红流苏发夹，元旦免费限定头饰', swatch: ['#f5cb5c', '#d64545'] },
  { id: 'cny_lion_hairclip', name: '新春福运金发饰', icon: '🏮', tag: '春节免费', desc: '朱红绒球配暖金小元宝发饰，除夕春节免费限定', swatch: ['#d63834', '#ffd366'] },
];

export const TOP_CATALOG: TopDef[] = [
  {
    id: 'casual_hoodie',
    name: '焦糖休闲卫衣',
    tag: '日常',
    desc: '松软焦糖暖橘连帽卫衣配奶油抽绳',
    swatch: ['#e08952', '#f2e6d5'],
    top: [224, 134, 78],
    inner: [248, 236, 214],
    accent: [252, 240, 218],
    pattern: 'hoodie',
  },
  {
    id: 'knit_cardigan',
    name: '鼠尾草针织开衫',
    tag: '治愈',
    desc: '温柔鼠尾草绿针织开衫配奶油内搭',
    swatch: ['#7b9e76', '#f4ead7'],
    top: [122, 160, 118],
    inner: [246, 236, 214],
    accent: [238, 224, 196],
    pattern: 'knit',
  },
  {
    id: 'preppy_academy',
    name: '英伦学院小西装',
    tag: '学院',
    desc: '深藏青小西装 + 暖白衬衫酒红领结',
    swatch: ['#3c4f76', '#b8464c'],
    top: [62, 82, 122],
    inner: [248, 244, 236],
    accent: [188, 66, 74],
    pattern: 'academy',
  },
  {
    id: 'cozy_pajamas',
    name: '云朵条纹睡衣上衣',
    tag: '居家',
    desc: '云朵浅蓝细条纹柔软居家睡衣',
    swatch: ['#8fbce0', '#dceefb'],
    top: [138, 184, 222],
    inner: [228, 242, 252],
    accent: [244, 249, 255],
    pattern: 'pajama',
  },
  {
    id: 'holiday_coat',
    name: '酒红毛呢大衣',
    tag: '优雅',
    desc: '勃艮第酒红毛呢大衣配奶油暖围巾',
    swatch: ['#a8464d', '#f5e6cc'],
    top: [168, 68, 76],
    inner: [246, 232, 206],
    accent: [245, 228, 194],
    pattern: 'coat',
  },
  {
    id: 'white_bathrobe',
    name: '云朵白色浴袍',
    tag: '4F 汤屋',
    desc: '松软纯白棉质浴袍配浅米色腰带',
    swatch: ['#faf7f2', '#e4d5be'],
    top: [248, 245, 238],
    inner: [232, 222, 206],
    accent: [216, 198, 170],
    pattern: 'bathrobe',
  },
  {
    id: 'batik_shirt',
    name: '印尼蜡染衬衫（Kemeja Batik）',
    tag: '文化',
    desc: '暖棕底色配古典金琥珀蜡染几何纹样',
    swatch: ['#6e3f24', '#e3b052'],
    top: [110, 63, 36],
    inner: [236, 198, 120],
    accent: [227, 176, 82],
    pattern: 'batik',
  },
  {
    id: 'neo_chinese',
    name: '新中式盘扣上衣',
    tag: '国风',
    desc: '黛青立领斜襟配鎏金盘扣，温润雅致',
    swatch: ['#345c63', '#f0cf78'],
    top: [52, 92, 99],
    inner: [240, 235, 224],
    accent: [240, 207, 120],
    pattern: 'neo_chinese',
  },
  {
    id: 'gym_sport',
    name: '运动速干健身衣',
    tag: '4F 健身',
    desc: '炭黑修身速干衣配荧光绿动感肩线',
    swatch: ['#2d3540', '#a6f03c'],
    top: [46, 54, 66],
    inner: [228, 236, 244],
    accent: [166, 240, 60],
    pattern: 'gym_sport',
  },
  {
    id: 'retro_college',
    name: '复古学院毛衣',
    tag: '学院',
    desc: '燕麦奶白V领绞花毛衣配墨绿学院边线',
    swatch: ['#f0e4cc', '#2e6146'],
    top: [240, 228, 204],
    inner: [252, 250, 245],
    accent: [46, 97, 70],
    pattern: 'retro_college',
  },
  {
    id: 'yellow_raincoat',
    name: '明黄连帽雨衣',
    tag: '雨天',
    desc: '亮眼明黄防水连帽雨衣配深色按扣',
    swatch: ['#f5c83b', '#4d3a24'],
    top: [245, 200, 59],
    inner: [255, 235, 148],
    accent: [77, 58, 36],
    pattern: 'raincoat',
  },
  {
    id: 'kigurumi_pajama',
    name: '恐龙/小熊连体睡衣',
    tag: '萌趣',
    desc: '柔软抹茶恐龙绒面连体衣配奶油肚兜',
    swatch: ['#74ab6e', '#faf0d2'],
    top: [116, 171, 110],
    inner: [250, 240, 210],
    accent: [242, 206, 92],
    pattern: 'kigurumi',
  },
  {
    id: 'island_resort',
    name: '海岛度假花衬衫',
    tag: '度假',
    desc: '珊瑚橘热带扶桑印花衬衫，巴厘岛阳光感',
    swatch: ['#eb6e52', '#ffe07d'],
    top: [235, 110, 82],
    inner: [255, 245, 224],
    accent: [255, 224, 125],
    pattern: 'island_resort',
  },
  {
    id: 'detective_trench',
    name: '侦探双排扣风衣',
    tag: '复古',
    desc: '经典卡其英伦风衣配腰带与双排暗扣',
    swatch: ['#c4a172', '#5c4028'],
    top: [196, 161, 114],
    inner: [244, 234, 214],
    accent: [92, 64, 40],
    pattern: 'trench',
  },
  {
    id: 'ny_red_sweater',
    name: '暖红围巾毛衣',
    tag: '2027 元旦',
    desc: '暖朱红绞花毛衣配奶油金纹围巾，跨年夜暖烘烘',
    swatch: ['#c83e3b', '#f7e5be'],
    top: [200, 62, 59],
    inner: [250, 235, 200],
    accent: [245, 203, 92],
    pattern: 'ny_sweater',
  },
  {
    id: 'ny_gold_festive',
    name: '跨年鎏金贺岁装',
    tag: '2027 元旦',
    desc: '暖奶油鎏金滚边外套配暖红内搭，轻奢温馨跨年感',
    swatch: ['#f3dfb8', '#d64545'],
    top: [242, 220, 178],
    inner: [204, 64, 58],
    accent: [242, 194, 72],
    pattern: 'ny_festive',
  },
  {
    id: 'cny_red_padded_jacket',
    name: '喜庆红棉袄',
    tag: '2027 春节',
    desc: '软绵绵朱红唐装棉袄配奶油绒毛领与金色盘扣，年味满满',
    swatch: ['#c9312e', '#f8e6c2'],
    top: [201, 49, 46],
    inner: [248, 232, 200],
    accent: [245, 201, 84],
    pattern: 'cny_padded',
  },
  {
    id: 'cny_gold_vest',
    name: '新春织金马甲',
    tag: '2027 春节',
    desc: '暖金滚边绯红拜年马甲叠穿奶油毛衣，利落喜庆',
    swatch: ['#d13d36', '#f2c45a'],
    top: [209, 61, 54],
    inner: [248, 238, 218],
    accent: [245, 204, 90],
    pattern: 'cny_vest',
  },
];

export const BOTTOM_CATALOG: BottomDef[] = [
  { id: 'denim_jeans', name: '经典丹宁牛仔裤', tag: '百搭', desc: '水洗复古蓝直筒牛仔裤', swatch: ['#4c6788', '#6c8ab0'], color: [76, 104, 140], accent: [108, 138, 176], pattern: 'solid' },
  { id: 'warm_chinos', name: '暖杏休闲长裤', tag: '治愈', desc: '柔和暖杏棉质直筒裤', swatch: ['#cfa87a', '#e3c49d'], color: [208, 170, 124], accent: [227, 196, 157], pattern: 'solid' },
  { id: 'plaid_trousers', name: '学院格纹裤', tag: '学院', desc: '暖灰细格纹英伦下装', swatch: ['#8b8378', '#5e5853'], color: [132, 124, 116], accent: [94, 88, 83], pattern: 'plaid' },
  { id: 'pajama_pants', name: '云朵条纹睡裤', tag: '居家', desc: '浅蓝条纹宽松睡裤', swatch: ['#7caad2', '#f0f7ff'], color: [124, 170, 210], accent: [240, 247, 255], pattern: 'stripe' },
  { id: 'charcoal_pants', name: '深炭灰修身裤', tag: '简约', desc: '利落深炭灰长裤，显瘦百搭', swatch: ['#574e4a', '#3d3734'], color: [88, 80, 76], accent: [61, 55, 52], pattern: 'solid' },
  { id: 'bathrobe_hem', name: '纯白浴袍下摆', tag: '汤屋', desc: '柔软纯白棉质浴袍下摆', swatch: ['#f4f0e8', '#dfd4c4'], color: [244, 240, 232], accent: [223, 212, 196], pattern: 'robe' },
  { id: 'espresso_slacks', name: '深咖休闲西裤', tag: '文化', desc: '深浓缩咖啡色垂感休闲裤，配蜡染绝佳', swatch: ['#4d382a', '#6e523e'], color: [77, 56, 42], accent: [110, 82, 62], pattern: 'solid' },
  { id: 'ink_wide_pants', name: '素黑国风阔腿裤', tag: '国风', desc: '水墨黑垂感阔腿裤，端庄大方', swatch: ['#2c2f36', '#464b54'], color: [44, 47, 54], accent: [70, 75, 84], pattern: 'solid' },
  { id: 'gym_shorts', name: '机能运动短裤', tag: '4F 健身', desc: '透气黑灰运动裤配荧光侧边条', swatch: ['#303842', '#a6f03c'], color: [48, 56, 66], accent: [166, 240, 60], pattern: 'shorts' },
  { id: 'khaki_straight', name: '卡其学院直筒裤', tag: '学院', desc: '温暖浅卡其斜纹棉布裤', swatch: ['#c4a87e', '#a3875f'], color: [196, 168, 126], accent: [163, 135, 95], pattern: 'solid' },
  { id: 'kigurumi_legs', name: '抹茶绒面连体裤', tag: '萌趣', desc: '与连体睡衣配套的软绵绵绒面裤腿', swatch: ['#6fa66a', '#f2e8c8'], color: [111, 166, 106], accent: [242, 232, 200], pattern: 'solid' },
  { id: 'cream_beach_shorts', name: '米白度假沙滩裤', tag: '度假', desc: '清爽米白亚麻短裤，轻盈自在', swatch: ['#efe3cc', '#d4c19e'], color: [239, 227, 204], accent: [212, 193, 158], pattern: 'shorts' },
  { id: 'trench_slacks', name: '深灰格调西裤', tag: '复古', desc: '英伦侦探风格深灰直筒西裤', swatch: ['#545963', '#3b3f47'], color: [84, 89, 99], accent: [59, 63, 71], pattern: 'solid' },
];

export const SHOES_CATALOG: ShoesDef[] = [
  {
    id: 'nike_dunk_panda',
    name: '经典白黑低帮板鞋',
    tag: 'Nike Dunk Panda',
    desc: '街头常青黑白熊猫撞色低帮板鞋',
    swatch: ['#1f2024', '#f8f8f8', '#2c2d33'],
    upper: [246, 246, 248],
    sole: [34, 35, 40],
    accent: [28, 29, 34],
    style: 'low',
  },
  {
    id: 'nike_aj1_chicago',
    name: '红白高帮篮球鞋',
    tag: 'Nike AJ1 Chicago',
    desc: '经典芝加哥公牛红白黑高帮篮球鞋',
    swatch: ['#cc2936', '#faf8f5', '#212126'],
    upper: [204, 41, 54],
    sole: [248, 246, 242],
    accent: [33, 33, 38],
    style: 'high',
  },
  {
    id: 'nike_p6000_silver',
    name: '复古银灰跑鞋',
    tag: 'Nike P-6000 / Vomero',
    desc: '千禧复古金属银灰网面缓震老爹跑鞋',
    swatch: ['#c8cfd6', '#7b8591', '#f2f5f7'],
    upper: [198, 206, 214],
    sole: [240, 244, 247],
    accent: [108, 118, 130],
    style: 'runner',
  },
  {
    id: 'nike_alphafly_volt',
    name: '荧光绿竞速跑鞋',
    tag: 'Nike Alphafly',
    desc: '高能荧光绿碳板厚底竞速跑鞋，4F 跑步机绝配',
    swatch: ['#b6f538', '#22282e', '#f5ffdb'],
    upper: [182, 245, 56],
    sole: [244, 250, 232],
    accent: [34, 40, 46],
    style: 'runner',
  },
  {
    id: 'nike_af1_white',
    name: '全白经典空军一号',
    tag: 'Nike AF1 White',
    desc: '干净利落的纯白厚底经典空军一号',
    swatch: ['#ffffff', '#eceef0', '#d8dce0'],
    upper: [250, 250, 252],
    sole: [236, 238, 242],
    accent: [218, 222, 228],
    style: 'low',
  },
  {
    id: 'canvas_bw',
    name: '黑白帆布鞋',
    tag: '经典休闲',
    desc: '黑色帆布鞋面配奶白橡胶鞋头与白底',
    swatch: ['#2d2f34', '#f7f4ec', '#52565e'],
    upper: [45, 47, 52],
    sole: [247, 244, 236],
    accent: [240, 236, 226],
    style: 'low',
  },
  {
    id: 'cream_slippers',
    name: '奶油居家毛绒拖鞋',
    tag: '居家治愈',
    desc: '软乎乎奶油奶黄毛绒拖鞋，踩在木地板超舒服',
    swatch: ['#f5dfb8', '#e6c18c', '#fff7e8'],
    upper: [245, 223, 184],
    sole: [224, 186, 134],
    accent: [255, 247, 232],
    style: 'slipper',
  },
  {
    id: 'sport_sandals',
    name: '运动凉鞋',
    tag: '海岛户外',
    desc: '机能织带户外运动凉鞋，清凉透气',
    swatch: ['#4d6658', '#d9c6a3', '#2e3d35'],
    upper: [77, 102, 88],
    sole: [46, 61, 53],
    accent: [217, 198, 163],
    style: 'sandal',
  },
  {
    id: 'brown_chelsea',
    name: '棕色切尔西靴',
    tag: '复古雅致',
    desc: '焦糖栗棕真皮切尔西短靴，搭风衣大衣满分',
    swatch: ['#8c5432', '#52301b', '#b5764c'],
    upper: [140, 84, 50],
    sole: [68, 40, 24],
    accent: [82, 48, 27],
    style: 'boot',
  },
  {
    id: 'dark_martens',
    name: '深色马丁靴',
    tag: '酷感工装',
    desc: '哑光黑厚底马丁靴配经典黄色车线',
    swatch: ['#262429', '#e6c245', '#423e47'],
    upper: [38, 36, 41],
    sole: [26, 25, 28],
    accent: [230, 194, 69],
    style: 'boot',
  },
];

export const COSTUME_CATALOG: CostumeDef[] = [
  {
    id: 'casual_hoodie',
    name: '焦糖休闲卫衣',
    tag: '日常',
    desc: '松软焦糖暖橘连帽卫衣 + 丹宁牛仔裤 + 空军一号白鞋',
    swatch: ['#e08952', '#4c6788', '#f8f8fa'],
    parts: { hat: 'none', top: 'casual_hoodie', bottom: 'denim_jeans', shoes: 'nike_af1_white' },
  },
  {
    id: 'batik_shirt',
    name: '印尼蜡染衬衫（Kemeja Batik）',
    tag: '印尼文化',
    desc: '暖棕琥珀传统蜡染衬衫 + 深咖休闲裤 + 棕色切尔西靴',
    swatch: ['#6e3f24', '#e3b052', '#4d382a'],
    parts: { hat: 'none', top: 'batik_shirt', bottom: 'espresso_slacks', shoes: 'brown_chelsea' },
  },
  {
    id: 'neo_chinese',
    name: '新中式盘扣上衣',
    tag: '国风',
    desc: '黛青立领鎏金盘扣上衣 + 素黑阔腿裤 + 黑白帆布鞋',
    swatch: ['#345c63', '#f0cf78', '#2c2f36'],
    parts: { hat: 'none', top: 'neo_chinese', bottom: 'ink_wide_pants', shoes: 'canvas_bw' },
  },
  {
    id: 'gym_sport',
    name: '运动健身套装',
    tag: '4F 健身房',
    desc: '炭黑荧光绿速干衣 + 机能运动短裤 + 荧光绿竞速跑鞋 + 导汗发带',
    swatch: ['#2d3540', '#a6f03c', '#303842'],
    parts: { hat: 'sport_headband', top: 'gym_sport', bottom: 'gym_shorts', shoes: 'nike_alphafly_volt' },
  },
  {
    id: 'retro_college',
    name: '复古学院毛衣',
    tag: '学院',
    desc: '燕麦奶白V领绞花毛衣 + 卡其直筒裤 + 经典白黑 Dunk 板鞋',
    swatch: ['#f0e4cc', '#2e6146', '#c4a87e'],
    parts: { hat: 'none', top: 'retro_college', bottom: 'khaki_straight', shoes: 'nike_dunk_panda' },
  },
  {
    id: 'yellow_raincoat',
    name: '明黄连帽雨衣',
    tag: '雨天',
    desc: '明黄防水连帽雨衣 + 丹宁牛仔裤 + 深色马丁靴',
    swatch: ['#f5c83b', '#4c6788', '#262429'],
    parts: { hat: 'none', top: 'yellow_raincoat', bottom: 'denim_jeans', shoes: 'dark_martens' },
  },
  {
    id: 'kigurumi_pajama',
    name: '恐龙/小熊连体睡衣',
    tag: '萌趣居家',
    desc: '抹茶恐龙绒面连体睡衣 + 恐龙连帽 + 奶油居家毛绒拖鞋',
    swatch: ['#74ab6e', '#faf0d2', '#f5dfb8'],
    parts: { hat: 'dino_hood', top: 'kigurumi_pajama', bottom: 'kigurumi_legs', shoes: 'cream_slippers' },
  },
  {
    id: 'island_resort',
    name: '海岛度假花衬衫+草帽',
    tag: '海岛度假',
    desc: '珊瑚橘热带花衬衫 + 海岛草帽 + 米白沙滩裤 + 运动凉鞋',
    swatch: ['#eb6e52', '#e6c57a', '#efe3cc'],
    parts: { hat: 'straw_hat', top: 'island_resort', bottom: 'cream_beach_shorts', shoes: 'sport_sandals' },
  },
  {
    id: 'detective_trench',
    name: '侦探风衣+贝雷帽',
    tag: '复古推理',
    desc: '卡其双排扣长风衣 + 复古贝雷帽 + 深灰西裤 + 棕色切尔西靴',
    swatch: ['#c4a172', '#7d583c', '#545963'],
    parts: { hat: 'beret', top: 'detective_trench', bottom: 'trench_slacks', shoes: 'brown_chelsea' },
  },
  {
    id: 'knit_cardigan',
    name: '鼠尾草针织开衫',
    tag: '治愈',
    desc: '温柔鼠尾草绿针织开衫 + 暖杏长裤 + 复古银灰跑鞋',
    swatch: ['#7b9e76', '#f4ead7', '#cfa87a'],
    parts: { hat: 'none', top: 'knit_cardigan', bottom: 'warm_chinos', shoes: 'nike_p6000_silver' },
  },
  {
    id: 'preppy_academy',
    name: '英伦学院风',
    tag: '学院',
    desc: '深藏青小西装 + 暖灰格纹下装 + 红白高帮篮球鞋',
    swatch: ['#3c4f76', '#b8464c', '#8b8378'],
    parts: { hat: 'none', top: 'preppy_academy', bottom: 'plaid_trousers', shoes: 'nike_aj1_chicago' },
  },
  {
    id: 'cozy_pajamas',
    name: '云朵舒适睡衣',
    tag: '居家',
    desc: '云朵浅蓝细条纹居家睡衣套装 + 奶油毛绒拖鞋',
    swatch: ['#8fbce0', '#dceefb', '#f5dfb8'],
    parts: { hat: 'none', top: 'cozy_pajamas', bottom: 'pajama_pants', shoes: 'cream_slippers' },
  },
  {
    id: 'holiday_coat',
    name: '酒红毛呢大衣',
    tag: '优雅',
    desc: '勃艮第酒红毛呢大衣 + 深炭灰裤 + 棕色切尔西靴',
    swatch: ['#a8464d', '#f5e6cc', '#574e4a'],
    parts: { hat: 'beanie', top: 'holiday_coat', bottom: 'charcoal_pants', shoes: 'brown_chelsea' },
  },
  {
    id: 'white_bathrobe',
    name: '云朵白色浴袍',
    tag: '4F 汤屋',
    desc: '松软纯白棉质浴袍 + 浅米色腰带 + 奶油居家拖鞋',
    swatch: ['#faf7f2', '#e4d5be', '#f5dfb8'],
    parts: { hat: 'none', top: 'white_bathrobe', bottom: 'bathrobe_hem', shoes: 'cream_slippers' },
  },
  {
    id: 'ny_red_sweater',
    name: '元旦暖红围巾毛衣',
    tag: '2027 限定免费',
    desc: '暖红绞花围巾毛衣 + 金色新年发夹 + 暖杏长裤 + 棕色切尔西靴',
    swatch: ['#c83e3b', '#f5cb5c', '#cfa87a'],
    parts: { hat: 'ny_gold_hairpin', top: 'ny_red_sweater', bottom: 'warm_chinos', shoes: 'brown_chelsea' },
  },
  {
    id: 'ny_gold_festive',
    name: '跨年鎏金贺岁装',
    tag: '2027 限定免费',
    desc: '奶油鎏金贺岁外套 + 金色新年发夹 + 深炭灰裤 + 黑白板鞋',
    swatch: ['#f3dfb8', '#f5cb5c', '#c83e3b'],
    parts: { hat: 'ny_gold_hairpin', top: 'ny_gold_festive', bottom: 'charcoal_pants', shoes: 'nike_dunk_panda' },
  },
  {
    id: 'cny_red_padded_jacket',
    name: '喜庆新春红棉袄',
    tag: '春节限定免费',
    desc: '喜庆红棉袄 + 新春福运金发饰 + 暖杏休闲裤 + 棕色切尔西靴',
    swatch: ['#c9312e', '#f5c954', '#f8e6c2'],
    parts: { hat: 'cny_lion_hairclip', top: 'cny_red_padded_jacket', bottom: 'warm_chinos', shoes: 'brown_chelsea' },
  },
  {
    id: 'cny_gold_vest',
    name: '新春织金拜年马甲',
    tag: '春节限定免费',
    desc: '新春织金马甲 + 金色新年发夹 + 墨青阔腿裤 + 黑白板鞋',
    swatch: ['#d13d36', '#f2c45a', '#f8eed9'],
    parts: { hat: 'ny_gold_hairpin', top: 'cny_gold_vest', bottom: 'ink_wide_pants', shoes: 'nike_dunk_panda' },
  },
];

export function getCostumeDef(id: CostumeId | string): CostumeDef {
  return COSTUME_CATALOG.find((c) => c.id === id) ?? COSTUME_CATALOG[0];
}

export function getHatDef(id: HatId | string | undefined): HatDef {
  return HAT_CATALOG.find((h) => h.id === id) ?? HAT_CATALOG[0];
}

export function getTopDef(id: TopId | string | undefined): TopDef {
  return TOP_CATALOG.find((t) => t.id === id) ?? TOP_CATALOG[0];
}

export function getBottomDef(id: BottomId | string | undefined): BottomDef {
  return BOTTOM_CATALOG.find((b) => b.id === id) ?? BOTTOM_CATALOG[0];
}

export function getShoesDef(id: ShoesId | string | undefined): ShoesDef {
  return SHOES_CATALOG.find((s) => s.id === id) ?? SHOES_CATALOG[0];
}

export function getDefaultPartsForCostume(costume: CostumeId | string): OutfitParts {
  const def = getCostumeDef(costume);
  return { ...def.parts };
}

export function resolveOutfitParts(
  costume: CostumeId | string,
  parts?: Partial<OutfitParts> | null
): OutfitParts {
  const base = getDefaultPartsForCostume(costume);
  if (!parts) return base;
  return {
    hat: HAT_CATALOG.some((h) => h.id === parts.hat) ? (parts.hat as HatId) : base.hat,
    top: TOP_CATALOG.some((t) => t.id === parts.top) ? (parts.top as TopId) : base.top,
    bottom: BOTTOM_CATALOG.some((b) => b.id === parts.bottom) ? (parts.bottom as BottomId) : base.bottom,
    shoes: SHOES_CATALOG.some((s) => s.id === parts.shoes) ? (parts.shoes as ShoesId) : base.shoes,
  };
}

/**
 * Draw crisp pixel-art hats layered cleanly above the character's hair.
 * scale = 1 for world renderer, scale = 2 for Wardrobe live preview canvas.
 */
export function drawPixelHat(
  ctx: CanvasRenderingContext2D,
  hat: HatId,
  cx: number,
  topY: number,
  scale = 1
): void {
  if (hat === 'none') return;
  ctx.save();
  ctx.translate(cx, topY);
  ctx.scale(scale, scale);
  const px = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  };

  switch (hat) {
    case 'straw_hat': {
      // Wide woven straw sunhat with coral ribbon
      px(-16, -2, 32, 5, '#3a241b');
      px(-15, -1, 30, 3, '#e8c77b');
      px(-10, -8, 20, 7, '#3a241b');
      px(-9, -7, 18, 5, '#f0d38b');
      px(-9, -3, 18, 2, '#e06448'); // coral band
      px(6, -3, 4, 3, '#ff8f70'); // ribbon bow
      break;
    }
    case 'beret': {
      // Cozy detective/artist camel beret tilted slightly
      px(-11, -3, 22, 5, '#3a241b');
      px(-12, -8, 23, 6, '#3a241b');
      px(-10, -7, 19, 5, '#855c3e');
      px(-8, -8, 15, 2, '#9e704e');
      px(-1, -11, 2, 3, '#4a3222'); // beret stem
      break;
    }
    case 'baseball_cap': {
      // Classic navy cap with cream front panel & visor
      px(-10, -8, 20, 8, '#3a241b');
      px(-9, -7, 18, 6, '#38527a');
      px(-4, -6, 8, 4, '#f5ede0');
      px(-11, -2, 24, 3, '#3a241b');
      px(-10, -1, 22, 2, '#2a3f61');
      break;
    }
    case 'beanie': {
      // Warm caramel knit beanie with folded cuff
      px(-10, -9, 20, 9, '#3a241b');
      px(-9, -8, 18, 7, '#b86d42');
      px(-10, -3, 20, 4, '#3a241b');
      px(-9, -2, 18, 2, '#d98e5e');
      px(-3, -12, 6, 4, '#3a241b');
      px(-2, -11, 4, 2, '#e8c49a'); // pom
      break;
    }
    case 'bucket_hat': {
      // Soft cream cotton bucket hat
      px(-13, -2, 26, 4, '#3a241b');
      px(-12, -1, 24, 2, '#e8dac0');
      px(-10, -8, 20, 7, '#3a241b');
      px(-9, -7, 18, 5, '#f5ebd8');
      px(-9, -3, 18, 1, '#c4ae8c');
      break;
    }
    case 'sport_headband': {
      // Charcoal + neon volt athletic headband
      px(-11, 1, 22, 5, '#3a241b');
      px(-10, 2, 20, 3, '#2a3038');
      px(-10, 3, 20, 1, '#a8f03a');
      break;
    }
    case 'bear_hood': {
      // Cute caramel bear ears headband/hood
      px(-12, -10, 7, 7, '#3a241b');
      px(-11, -9, 5, 5, '#b57b4a');
      px(-10, -8, 3, 3, '#f2d3b1');
      px(5, -10, 7, 7, '#3a241b');
      px(6, -9, 5, 5, '#b57b4a');
      px(7, -8, 3, 3, '#f2d3b1');
      px(-10, -4, 20, 4, '#3a241b');
      px(-9, -3, 18, 2, '#b57b4a');
      break;
    }
    case 'dino_hood': {
      // Cute matcha dino hood with golden spikes
      px(-10, -9, 20, 8, '#3a241b');
      px(-9, -8, 18, 6, '#6da368');
      // 3 golden dino spikes on top
      px(-7, -12, 4, 4, '#3a241b');
      px(-6, -11, 2, 3, '#f0cf5b');
      px(-2, -13, 4, 5, '#3a241b');
      px(-1, -12, 2, 4, '#f0cf5b');
      px(3, -12, 4, 4, '#3a241b');
      px(4, -11, 2, 3, '#f0cf5b');
      break;
    }
    case 'ny_gold_hairpin': {
      // Delicate golden New Year star hairpin with tiny warm-red bead accent
      px(5, -3, 8, 5, '#3a241b');
      px(6, -2, 6, 3, '#f5cb5c');
      px(7, -3, 4, 1, '#fff3b8');
      px(8, -1, 2, 2, '#d64545');
      px(11, 0, 2, 3, '#e04f48');
      break;
    }
    case 'cny_lion_hairclip': {
      // Festive Spring Festival red-gold hairclip with twin fluffy cream pom-poms & mini gold ingot
      px(-10, -7, 6, 6, '#3a241b');
      px(-9, -6, 4, 4, '#d63834');
      px(-8, -7, 2, 2, '#fff2cf');
      px(4, -7, 6, 6, '#3a241b');
      px(5, -6, 4, 4, '#d63834');
      px(6, -7, 2, 2, '#fff2cf');
      // Center golden crown / ingot band
      px(-4, -8, 8, 4, '#3a241b');
      px(-3, -7, 6, 2, '#f5cb5c');
      px(-1, -8, 2, 2, '#fff4b8');
      break;
    }
  }
  ctx.restore();
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function applyShadedColor(
  srcLum: number,
  refLum: number,
  target: [number, number, number]
): [number, number, number] {
  const ratio = Math.max(0.55, Math.min(1.28, srcLum / Math.max(40, refLum)));
  return [
    clampByte(target[0] * ratio),
    clampByte(target[1] * ratio),
    clampByte(target[2] * ratio),
  ];
}

function isDarkOutline(r: number, g: number, b: number): boolean {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum < 86;
}

function isSkinPixel(r: number, g: number, b: number): boolean {
  return r > 225 && g > 165 && g < 220 && b > 125 && b < 185 && r - b > 68;
}

export class CostumeSpriteBaker {
  private cache = new Map<string, HTMLCanvasElement>();

  public getSheet(
    character: CharacterId,
    costume: CostumeId,
    kind: 'walk' | 'poses',
    sourceImg: HTMLImageElement,
    parts?: Partial<OutfitParts> | null
  ): HTMLCanvasElement {
    const resolved = resolveOutfitParts(costume, parts);
    const key = `${character}:${resolved.top}:${resolved.bottom}:${resolved.shoes}:${kind}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    // Cap cache size to avoid unbounded memory if user mixes many combos
    if (this.cache.size > 48) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }

    const canvas = document.createElement('canvas');
    canvas.width = sourceImg.naturalWidth || sourceImg.width;
    canvas.height = sourceImg.naturalHeight || sourceImg.height;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sourceImg, 0, 0);

    const topDef = getTopDef(resolved.top);
    const bottomDef = getBottomDef(resolved.bottom);
    const shoesDef = getShoesDef(resolved.shoes);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    const cellW = kind === 'walk' ? 64 : 80;
    const cellH = 80;
    const cols = Math.floor(canvas.width / cellW);
    const rows = Math.floor(canvas.height / cellH);

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const isSleepCell = kind === 'poses' && col === 5;
        const isSitCell = kind === 'poses' && col < 5;

        for (let ly = 0; ly < cellH; ly++) {
          for (let lx = 0; lx < cellW; lx++) {
            const gx = col * cellW + lx;
            const gy = row * cellH + ly;
            const idx = (gy * canvas.width + gx) * 4;
            if (data[idx + 3] < 128) continue;

            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];

            if (isDarkOutline(r, g, b)) continue;

            let zone: 'head' | 'top' | 'inner' | 'bottom' | 'shoes' = 'head';

            if (isSleepCell) {
              const diag = lx + ly;
              if (diag < 70) zone = 'head';
              else if (diag < 89) zone = 'top';
              else if (diag < 105) zone = 'bottom';
              else zone = 'shoes';
            } else {
              const neckY = isSitCell ? 46 : 41;
              const waistY = isSitCell ? 61 : character === 'lin' ? 57 : 60;
              const shoeY = isSitCell ? 71 : 69;

              if (ly < neckY) {
                zone = 'head';
              } else if (ly < waistY) {
                if ((lx < 23 || lx > cellW - 23) && isSkinPixel(r, g, b)) {
                  zone = 'head';
                } else if (
                  character === 'lin' &&
                  r > 215 &&
                  g > 200 &&
                  b > 165 &&
                  Math.abs(lx - cellW * 0.5) < 7
                ) {
                  zone = 'inner';
                } else if (
                  character === 'milo' &&
                  ly <= neckY + 4 &&
                  Math.abs(lx - cellW * 0.5) < 5
                ) {
                  zone = 'inner';
                } else {
                  zone = 'top';
                }
              } else if (ly < shoeY) {
                zone = 'bottom';
              } else {
                zone = 'shoes';
              }
            }

            if (zone === 'head') continue;

            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const refLum =
              zone === 'top'
                ? character === 'lin'
                  ? 142
                  : 214
                : zone === 'inner'
                  ? 226
                  : zone === 'bottom'
                    ? character === 'lin'
                      ? 192
                      : 136
                    : 185;

            let target: [number, number, number] = topDef.top;
            if (zone === 'inner') target = topDef.inner;
            else if (zone === 'bottom') target = bottomDef.color;
            else if (zone === 'shoes') target = shoesDef.upper;

            const cx = Math.abs(lx - cellW * 0.5);
            if (!isSleepCell) {
              const neckY = isSitCell ? 46 : 41;
              const shoeY = isSitCell ? 71 : 69;

              // === Top Patterns ===
              if (zone === 'top') {
                switch (topDef.pattern) {
                  case 'pajama':
                    if (lx % 4 === 0) target = topDef.accent;
                    break;
                  case 'academy':
                    if (ly <= neckY + 5 && cx <= 3) target = topDef.accent;
                    else if (ly <= neckY + 8 && cx <= 5) target = topDef.inner;
                    break;
                  case 'coat':
                    if (ly <= neckY + 4 && cx <= 9) target = topDef.accent;
                    else if (cx <= 1 && ly > neckY + 5 && (ly - neckY) % 4 === 0) target = [238, 198, 108];
                    break;
                  case 'hoodie':
                    if (ly >= neckY + 1 && ly <= neckY + 6 && (cx === 3 || cx === 4)) target = topDef.accent;
                    break;
                  case 'knit':
                    if (cx <= 3 && ly > neckY + 1) target = topDef.inner;
                    break;
                  case 'bathrobe':
                    if (ly >= neckY && ly <= neckY + 6 && cx <= 3) target = topDef.inner;
                    else if (ly >= neckY + 11 && ly <= neckY + 13) target = topDef.accent;
                    break;
                  case 'batik':
                    // Indonesian Batik geometric diamond motif
                    if ((lx + ly) % 5 === 0 || (lx - ly + 64) % 5 === 0) {
                      target = topDef.accent;
                    } else if ((lx + ly) % 5 === 2 && lx % 2 === 0) {
                      target = topDef.inner;
                    }
                    break;
                  case 'neo_chinese':
                    // Mandarin collar + golden frog-button diagonal clasp
                    if (ly <= neckY + 2 && cx <= 5) target = topDef.accent;
                    else if (ly >= neckY + 4 && ly <= neckY + 12 && (ly - neckY) % 3 === 0 && cx <= 3) {
                      target = topDef.accent;
                    }
                    break;
                  case 'gym_sport':
                    // Athletic neon volt side & chest speed stripes
                    if (cx >= 7 && cx <= 9) target = topDef.accent;
                    else if (ly === neckY + 4 && cx <= 4) target = topDef.accent;
                    break;
                  case 'retro_college':
                    // Cream cable sweater with forest green V-neck trim & hem stripe
                    if (ly <= neckY + 5 && Math.abs(cx - (neckY + 5 - ly)) <= 1) target = topDef.accent;
                    else if (ly >= neckY + 13 && ly <= neckY + 14) target = topDef.accent;
                    break;
                  case 'raincoat':
                    // Bright yellow raincoat center placket + snap buttons
                    if (cx <= 1 && (ly - neckY) % 4 === 0) target = topDef.accent;
                    else if (ly <= neckY + 3 && cx <= 7) target = topDef.inner;
                    break;
                  case 'kigurumi':
                    // Soft cream belly patch
                    if (cx <= 4 && ly >= neckY + 4 && ly <= neckY + 13) target = topDef.inner;
                    break;
                  case 'island_resort':
                    // Tropical hibiscus floral dots
                    if ((lx * 3 + ly * 5) % 11 === 0) target = topDef.accent;
                    else if ((lx * 5 + ly * 3) % 13 === 0) target = [88, 178, 108];
                    break;
                  case 'trench':
                    // Khaki trench coat lapel + waist belt + double-breasted buttons
                    if (ly >= neckY + 10 && ly <= neckY + 12) target = topDef.accent;
                    else if ((cx === 3 || cx === 4) && ly > neckY + 3 && (ly - neckY) % 4 === 0) target = topDef.accent;
                    break;
                  case 'ny_sweater':
                    // Warm red sweater with cream-gold scarf wrap & festive gold knit trim
                    if (ly <= neckY + 4 && cx <= 8) target = (lx + ly) % 3 === 0 ? topDef.accent : topDef.inner;
                    else if (cx >= 2 && cx <= 4 && ly > neckY + 4 && ly <= neckY + 10) target = topDef.inner;
                    else if (ly === neckY + 13) target = topDef.accent;
                    break;
                  case 'ny_festive':
                    // Cream festive jacket with warm-red inner collar & gold trim
                    if (cx <= 3 && ly > neckY && ly <= neckY + 12) target = topDef.inner;
                    else if (cx === 4 && ly > neckY && ly <= neckY + 13) target = topDef.accent;
                    else if (ly === neckY + 13) target = topDef.accent;
                    break;
                  case 'cny_padded':
                    // Festive crimson padded Tang jacket with cream fur collar, hem & gold frog buttons
                    if (ly <= neckY + 2 && cx <= 8) target = topDef.inner;
                    else if (ly >= neckY + 13) target = topDef.inner;
                    else if (cx <= 2 && ly > neckY + 2 && (ly - neckY) % 3 === 0) target = topDef.accent;
                    else if ((lx + ly) % 7 === 0 && cx > 3) target = topDef.accent;
                    break;
                  case 'cny_vest':
                    // Crimson brocade vest with golden border over cream sweater sleeves
                    if (cx >= 7) target = topDef.inner;
                    else if (cx === 6 || ly === neckY + 13) target = topDef.accent;
                    else if (ly <= neckY + 3 && cx <= 3) target = topDef.inner;
                    else if (cx <= 1 && ly > neckY + 3 && (ly - neckY) % 3 === 0) target = topDef.accent;
                    break;
                }
              }

              // === Bottom Patterns ===
              if (zone === 'bottom') {
                if (bottomDef.pattern === 'plaid' && (lx % 5 === 0 || ly % 4 === 0)) {
                  target = bottomDef.accent;
                } else if (bottomDef.pattern === 'stripe' && lx % 4 === 0) {
                  target = bottomDef.accent;
                } else if (bottomDef.pattern === 'shorts' && ly >= shoeY - 3) {
                  // Show warm leg/sock contrast below athletic/beach shorts
                  target = [235, 206, 178];
                } else if (bottomDef.pattern === 'shorts' && cx >= 6 && cx <= 7) {
                  target = bottomDef.accent;
                } else if (bottomDef.pattern === 'robe' && cx <= 1 && ly % 2 === 0) {
                  target = bottomDef.accent;
                }
              }

              // === Shoes Styling (Nike Dunk Panda / AJ1 Chicago / Alphafly / etc.) ===
              if (zone === 'shoes') {
                const dyShoe = ly - shoeY;
                if (shoesDef.style === 'high' || shoesDef.style === 'boot') {
                  if (dyShoe >= 4) target = shoesDef.sole;
                  else if (dyShoe === 2 && lx % 2 === 0) target = shoesDef.accent;
                  else target = shoesDef.upper;
                } else if (shoesDef.style === 'runner') {
                  if (dyShoe >= 3) target = shoesDef.sole;
                  else if (dyShoe === 1) target = shoesDef.accent;
                  else target = shoesDef.upper;
                } else if (shoesDef.style === 'low') {
                  // Crisp two-tone Dunk Panda / Canvas / AF1 contrast
                  if (dyShoe >= 4) target = shoesDef.sole;
                  else if (dyShoe <= 1 && cx >= 3) target = shoesDef.accent;
                  else target = shoesDef.upper;
                } else if (shoesDef.style === 'sandal') {
                  if (dyShoe >= 4) target = shoesDef.sole;
                  else if (dyShoe === 2) target = shoesDef.accent;
                  else target = shoesDef.upper;
                } else {
                  target = dyShoe >= 4 ? shoesDef.sole : shoesDef.upper;
                }
              }
            } else if (topDef.pattern === 'pajama' && (zone === 'top' || zone === 'bottom')) {
              if ((lx - ly + 120) % 4 === 0) target = topDef.accent;
            }

            const [nr, ng, nb] = applyShadedColor(lum, refLum, target);
            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    this.cache.set(key, canvas);
    return canvas;
  }
}
