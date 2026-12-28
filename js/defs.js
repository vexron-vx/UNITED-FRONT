// Game definitions: buildings, units, needs
export const NEEDS = [
  {k:'food',fa:'غذا',ic:'🌾',col:'#e8c547'},
  {k:'housing',fa:'مسکن',ic:'🏠',col:'#e88a47'},
  {k:'jobs',fa:'اشتغال',ic:'💼',col:'#47a3e8'},
  {k:'health',fa:'بهداشت',ic:'🏥',col:'#e84767'},
  {k:'security',fa:'امنیت',ic:'🛡️',col:'#8a7be8'},
  {k:'energy',fa:'انرژی',ic:'⚡',col:'#5fd38a'},
];
// cov: coverage of province need (fraction) per level 1; inc: income per month (billion $) per level
export const BUILD = {
  house:   {fa:'خانه‌های مسکونی',ic:'🏘️',cost:0.6,need:'housing',cov:0.22,model:{def:'village-house',desert:'adobe-house',steppe:'adobe-house',savanna:'adobe-house'},size:34},
  apart:   {fa:'مجتمع آپارتمانی',ic:'🏢',cost:1.4,need:'housing',cov:0.4,model:{def:'apartment-block'},lvlModel:{3:'korean-apartment-tower'},size:42},
  farm:    {fa:'مزرعه و انبار غله',ic:'🌾',cost:0.7,need:'food',cov:0.3,model:{def:'hay-barn'},lvlModel:{2:'grain-silos',3:'grain-silos'},size:40,farm:true},
  factory: {fa:'کارخانه',ic:'🏭',cost:2.0,need:'jobs',cov:0.28,inc:0.12,model:{def:'factory-hall'},lvlModel:{3:'warehouse'},size:52},
  office:  {fa:'مرکز سرمایه‌گذاری',ic:'🏦',cost:3.2,need:'jobs',cov:0.15,inc:0.28,model:{def:'office-tower'},size:44},
  refinery:{fa:'پالایشگاه نفت',ic:'🛢️',cost:3.5,need:'jobs',cov:0.1,inc:0.35,model:{def:'refinery-unit'},size:50,oil:true},
  hospital:{fa:'بیمارستان',ic:'🏥',cost:1.6,need:'health',cov:0.35,model:{def:'hospital-building'},size:52},
  police:  {fa:'کلانتری',ic:'🚓',cost:1.0,need:'security',cov:0.35,model:{def:'police-station'},size:40},
  power:   {fa:'نیروگاه',ic:'⚡',cost:1.5,need:'energy',cov:0.35,model:{def:'solar-farm-block'},lvlModel:{2:'wind-turbine',3:'cooling-tower'},size:46},
  barracks:{fa:'پادگان',ic:'🪖',cost:1.5,mil:true,model:{def:'military-barracks-building'},size:46,trains:['inf','ifv']},
  base:    {fa:'پایگاه زرهی',ic:'🛡️',cost:3.0,mil:true,model:{def:'army-base'},size:48,trains:['tank','art','drone']},
  airbase: {fa:'پایگاه هوایی',ic:'✈️',cost:4.5,mil:true,model:{def:'aircraft-hangar'},size:56,trains:['heli','jet','drone']},
  port:    {fa:'پایگاه دریایی',ic:'⚓',cost:4.5,mil:true,coast:true,model:{def:'tugboat'},size:40,trains:['ship','sub','carrier']},
  bunker:  {fa:'سنگر دفاعی',ic:'🧱',cost:0.8,mil:true,need:'security',cov:0.06,def:0.3,model:{def:'timber-sandbag-bunker'},size:20},
  tower:   {fa:'برجک نگهبانی',ic:'🗼',cost:0.5,mil:true,need:'security',cov:0.05,def:0.15,model:{def:'military-guard-tower'},size:26},
  hall:    {fa:'ساختمان دولت',ic:'🏛️',cost:0,gov:true,need:'security',cov:0.2,inc:0.3,model:{def:'town-hall'},size:46,nobuild:true},
};
export const BUILD_ORDER=['house','apart','farm','factory','office','refinery','hospital','police','power','barracks','base','airbase','port','bunker','tower'];
export const LVL_COV=[0,1,1.8,2.5], LVL_COST=[0,1,1.5,2.2];
export const UNITS = {
  inf:  {fa:'سرباز پیاده',ic:'🪖',cost:0.15,up:0.008,atk:1,def:2,model:'army-soldier-in-desert-camouflage',sz:1.8,kind:'land'},
  ifv:  {fa:'نفربر زرهی',ic:'🚙',cost:0.6,up:0.03,atk:3,def:4,model:'tracked-infantry-fighting-vehicle_1',map:'tracked-infantry-fighting-vehicle_2',sz:7,kind:'land'},
  tank: {fa:'تانک',ic:'🛞',cost:1.0,up:0.05,atk:6,def:5,model:'main-battle-tank_1',map:'main-battle-tank_2',sz:9.5,kind:'land'},
  art:  {fa:'توپخانه',ic:'💥',cost:0.8,up:0.04,atk:5,def:2,model:'towed-howitzer_1',map:'towed-howitzer_2',sz:9,kind:'land'},
  drone:{fa:'پهپاد',ic:'🛸',cost:0.7,up:0.03,atk:4,def:1,model:'military-surveillance-drone',sz:10,kind:'air',range:16},
  heli: {fa:'بالگرد تهاجمی',ic:'🚁',cost:1.5,up:0.08,atk:7,def:3,model:'attack-helicopter',sz:16,kind:'air',range:8},
  jet:  {fa:'جنگنده',ic:'✈️',cost:3.0,up:0.15,atk:10,def:4,model:'stealth-fighter_1',map:'stealth-fighter_2',sz:18,kind:'air',range:24},
  ship: {fa:'ناو جنگی',ic:'🚢',cost:4.0,up:0.2,atk:8,def:8,model:'vintage-battleship',sz:120,kind:'sea'},
  sub:  {fa:'زیردریایی',ic:'🐋',cost:3.0,up:0.15,atk:7,def:6,model:'black-military-submarine',sz:70,kind:'sea'},
  carrier:{fa:'ناو هواپیمابر',ic:'🛳️',cost:10,up:0.5,atk:12,def:12,model:'aircraft-carrier',sz:200,kind:'sea'},
};
export const UNIT_ORDER=['inf','ifv','tank','art','drone','heli','jet','ship','sub','carrier'];
export const BIOME_FA={desert:'بیابانی',steppe:'نیمه‌خشک',savanna:'ساوانا',forest:'جنگلی',jungle:'جنگل استوایی',taiga:'جنگل سوزنی‌برگ',green:'سرسبز',snow:'یخ‌زده'};
export const DECOR={
  desert:[['rock-outcrop_2',8],['granite-boulder_2',3],['savanna-thornbush_2',3],['rock-outcrop_2',6],['granite-boulder_2',4],['red-sandstone-mesa_2',16]],
  steppe:[['savanna-thornbush_2',4],['olive-tree_2',8],['granite-boulder_2',3],['rock-outcrop_2',8]],
  savanna:[['umbrella-acacia_2',11],['savanna-thornbush_2',4],['granite-boulder_2',3]],
  forest:[['scots-pine_2',18],['olive-tree_2',9],['granite-boulder_2',3]],
  green:[['olive-tree_2',9],['scots-pine_2',18],['granite-boulder_2',3]],
  jungle:[['banana-plant_2',6],['umbrella-acacia_2',12],['olive-tree_2',10]],
  taiga:[['snowy-pine_2',13],['scots-pine_2',18],['granite-boulder_2',3]],
  snow:[['snowy-pine_2',13],['granite-boulder_2',3],['rock-outcrop_2',8]],
};
export const MONTHS=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
export const fmtPop=n=>n>=1e9?(n/1e9).toFixed(2)+' میلیارد':n>=1e6?(n/1e6).toFixed(1)+' میلیون':n>=1e3?Math.round(n/1e3)+' هزار':String(Math.round(n));
export const fmtB=x=>'\u2066$'+(Math.abs(x)>=100?x.toFixed(0):x.toFixed(1))+'B\u2069';
export const fa=s=>String(s).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
// Ultra: Poly Haven photoreal decor (ph/ = models/ph/*.glb)
export const DECOR_HD={
  desert:[['ph/quiver_tree_01',12],['ph/quiver_tree_02',10],['ph/namaqualand_boulder_02',6],['ph/namaqualand_boulder_05',5],['ph/stone_01',3],['red-sandstone-mesa_2',16],['ph/shrub_02',3],['ph/dead_tree_trunk_02',6]],
  steppe:[['ph/searsia_lucida',9],['ph/island_tree_02',10],['ph/namaqualand_boulder_05',4],['ph/stone_01',3],['ph/shrub_02',3],['ph/rock_09',3],['olive-tree_2',8]],
  savanna:[['umbrella-acacia_2',11],['ph/quiver_tree_02',9],['ph/searsia_lucida',8],['ph/namaqualand_boulder_02',4],['ph/shrub_02',3]],
  forest:[['scots-pine_2',18],['ph/island_tree_02',11],['ph/searsia_lucida',8],['ph/rock_moss_set_01',5],['ph/shrub_03',2],['ph/dead_tree_trunk_02',6],['scots-pine_2',16]],
  green:[['ph/jacaranda_tree',13],['ph/island_tree_02',11],['ph/searsia_lucida',8],['ph/rock_moss_set_01',5],['ph/shrub_02',3],['ph/shrub_04',3],['scots-pine_2',18]],
  jungle:[['banana-plant_2',6],['ph/island_tree_02',12],['ph/jacaranda_tree',14],['ph/searsia_lucida',8],['ph/shrub_04',3]],
  taiga:[['snowy-pine_2',13],['scots-pine_2',18],['ph/fir_sapling',8],['ph/rock_moss_set_01',5],['ph/rock_09',3]],
  snow:[['snowy-pine_2',13],['ph/namaqualand_boulder_05',4],['rock-outcrop_2',8],['ph/rock_09',3]],
};
// props dressed around military buildings in Ultra: [model, size relative to soldier height]
export const MIL_PROPS=[['ph/wooden_military_crate',0.8],['ph/old_military_crate',1.6],['ph/metal_jerrycan_green',0.3],['ph/concrete_road_barrier',1.6],['ph/portable_generator',0.7],['ph/Barrel_01',0.45],['ph/portable_searchlight',0.45]];
