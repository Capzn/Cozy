export const SIZE=500, DAY=840, CYCLE=900, SEASON_DAYS=30, SPEED=1.6;
export const RES={wood:'🪵 Holz',stone:'🪨 Stein',food:'🍎 Nahrung',gold:'🪙 Gold'};
export const BUILDINGS={
 townhall:{name:'Rathaus',size:3,cost:{},store:300,homes:8,roof:0x4f86c6,unique:true},
 house:{name:'Haus',size:2,cost:{wood:15},homes:4,roof:0xe0719a},
 storage:{name:'Lager',size:2,cost:{wood:20,stone:10},store:200,roof:0x4f86c6},
 lumber:{name:'Holzfäller',size:2,cost:{wood:15},jobs:2,radius:15,target:'tree',gives:'wood',roof:0x9c6b43},
 quarry:{name:'Steinbruch',size:2,cost:{wood:20},jobs:2,radius:15,target:'rock',gives:'stone',roof:0x8d8f94}};
export const SEASONS=[
 {name:'Frühling',grass:0xaed88a,leaf:0x6db858,pink:0xf29ac6,purple:0xc58be0,pine:0x5cab66,sun:0xfff2e2},
 {name:'Sommer',grass:0x93c96b,leaf:0x4fa348,pink:0xee8fbc,purple:0xb57fd6,pine:0x3f8c52,sun:0xffe8c0},
 {name:'Herbst',grass:0xc4b566,leaf:0xe8992f,pink:0xd9603c,purple:0xeac13d,pine:0x5d8a50,sun:0xffd7a8},
 {name:'Winter',grass:0xeef3f7,leaf:0xdde8ee,pink:0xe9e2ee,purple:0xd5dbea,pine:0x9fbcb4,sun:0xd5e2ff}];
