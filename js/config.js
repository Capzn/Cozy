export const SIZE=500, DAY=840, CYCLE=900, SEASON_DAYS=30, SPEED=1.6;
export const RES={wood:'🪵 Holz',stone:'🪨 Stein',food:'🍎 Nahrung',gold:'🪙 Gold'};
export const BUILDINGS={
 townhall:{name:'Rathaus',size:3,cost:{},store:300,homes:8,roof:0x4f86c6,unique:true},
 house:{name:'Haus',size:2,cost:{wood:15},homes:4,roof:0xe0719a},
 storage:{name:'Lager',size:2,cost:{wood:20,stone:10},store:200,roof:0x4f86c6},
 lumber:{name:'Holzfäller',size:2,cost:{wood:15},jobs:2,radius:15,target:'tree',gives:'wood',roof:0x9c6b43},
 quarry:{name:'Steinbruch',size:2,cost:{wood:20},jobs:2,radius:15,target:'rock',gives:'stone',roof:0x8d8f94}};
export const SEASONS=[
 {name:'Frühling',grass:0x9fd46a,leaf:0x7cc95a,blossom:0xf4a6cf,sun:0xfff4e0},
 {name:'Sommer',grass:0x86bd4c,leaf:0x4f9e3f,blossom:0x66ad4a,sun:0xffe9bd},
 {name:'Herbst',grass:0xbcae5c,leaf:0xe08a2e,blossom:0xc94f35,sun:0xffd9a8},
 {name:'Winter',grass:0xeef3f7,leaf:0xdfe8ee,blossom:0xc9d6df,sun:0xcfdfff}];
