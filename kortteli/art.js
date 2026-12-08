/* Original low-poly board pieces. Project each model onto the same isometric grid. */
(function () {
  "use strict";
  const point=([x,y,z])=>[38+(x-y)*1.17,39+(x+y)*.53-z];
  const polygon=(points,fill)=>'<polygon points="'+points.map(p=>point(p).map(n=>n.toFixed(1)).join(",")).join(" ")+'" fill="'+fill+'"/>';
  const path=(d,fill)=>'<path d="'+d+'" fill="'+fill+'"/>';
  const line=(d,color,width=2)=>'<path d="'+d+'" stroke="'+color+'" stroke-width="'+width+'" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  const circle=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
  const shade=(hex,k)=>"#"+[1,3,5].map(i=>Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k)).toString(16).padStart(2,"0")).join("");
  function block(x,y,z,w,d,h,color) {
    const a=x+w,b=y+d,t=z+h;
    return polygon([[x,b,z],[a,b,z],[a,b,t],[x,b,t]],shade(color,.89))+
      polygon([[a,y,z],[a,b,z],[a,b,t],[a,y,t]],shade(color,.68))+
      polygon([[x,y,t],[a,y,t],[a,b,t],[x,b,t]],color);
  }
  function house(x,y,w,d,h,wall,roof){
    const a=x+w,b=y+d,m=y+d/2,peak=h+Math.min(7,d*.64);
    let s=block(x,y,0,w,d,h,wall);
    s+=polygon([[a,y,h],[a,m,peak],[a,b,h]],shade(wall,.78));
    s+=polygon([[x-.8,y-.8,h],[a+.8,y-.8,h],[a+.8,m,peak],[x-.8,m,peak]],roof);
    s+=polygon([[x-.8,m,peak],[a+.8,m,peak],[a+.8,b+.8,h],[x-.8,b+.8,h]],shade(roof,.8));
    for(let i=2;i<w-1;i+=4){s+=polygon([[x+i,b+.03,h-2],[x+i+1.9,b+.03,h-2],[x+i+1.9,b+.03,h-5],[x+i,b+.03,h-5]],"#515579");}
    return s;
  }
  function pine(x,y,z=0,size=1){
    let s=block(x-1,y-1,z,2,2,5*size,"#98664c");
    for(const [low,r,h,color] of [[3,5,11,"#329970"],[8,4,10,"#63c47a"]]){
      const zz=z+low*size,v=r*size,top=[x,y,zz+h*size];
      s+=polygon([[x-v,y-v,zz],[x+v,y-v,zz],[x+v,y+v,zz],top],shade(color,.74));
      s+=polygon([[x-v,y-v,zz],top,[x-v,y+v,zz]],color);
      s+=polygon([[x-v,y+v,zz],top,[x+v,y+v,zz]],shade(color,.94));
    }return s;
  }
  const land=(c="#7ec189")=>block(-11,-9,-3,23,19,3,c);
  const bay=()=>block(-12,-10,-3,25,21,3,"#55cfdd");
  function market(color){
    let s=block(-10,-8,0,20,15,12,"#f1e7d4")+block(-11,-9,10,22,17,3,color);
    s+=block(-8,7.2,0,15,.3,7,"#76abc4");
    for(const x of [-7,-2,3])s+=block(x,7.4,0,.8,.2,7,"#dce4da");
    for(const y of [-6,-1,4])s+=block(10.1,y,2,.2,3.2,5,"#5a91a7");
    s+=block(-10,7.4,7,20,2,2.4,color);
    for(const x of [-9,-3,3])s+=block(x,7.4,7.2,2.8,2.2,2.4,"#fff0c8");
    return s+block(0,-5,13,6,6,3,"#d7e3e5");
  }
  function tower(){
    return land()+block(-6,-5,0,12,10,16,"#7ab9e6")+house(-7,-6,14,12,17,"#90c9e8","#e57771")+
      block(-2,-2,19,4,4,8,"#a5e0ea")+polygon([[-4,-3,27],[4,-3,27],[4,4,27],[0,0,37]],"#e87388")+
      polygon([[-4,-3,27],[0,0,37],[-4,4,27],[4,4,27]],"#bc5467")+pine(-8,6,0,.47);
  }
  function beach(){
    return bay()+block(-10,-8,0,13,14,1.3,"#fbd99b")+line("M36 40V18","#663e43",2.4)+
      path("M19 24q3-13 17-17 14 4 18 17l-7-2-6 3-7-3-7 3z","#ff9187")+
      path("M36 7q-6 7-9 18l7-3 7 3z","#ffe7ae")+path("M36 7q12 4 18 17l-7-2z","#df615e")+
      line("m20 41 8 3m-1-6 8 3","#fff0c7",2);
  }
  function boat(steam=false){
    let s=bay()+polygon([[-12,0,1],[-5,-4,1],[9,-4,1],[13,0,1],[7,4,1],[-6,4,1]],"#f0ead4");
    s+=polygon([[-12,0,1],[-6,4,1],[7,4,1],[13,0,1],[7,4,-2],[-5,4,-2]],"#d97356");
    if(steam)return s+block(-6,-3,1,13,6,5,"#f1dea1")+block(-4,-2,6,7,4,4,"#fff4d5")+block(1,-1,10,2.5,2.5,6,"#ba6b42");
    return s+line("M38 40V8","#f2ceb4",1.9)+path("M36 10 18 34l18 3z","#fcf4da")+path("m40 14 12 22-12-2z","#ffab75");
  }
  const models={
    houses:()=>land()+house(-9,-7,11,8,7,"#ffdfaf","#d6775d")+house(1,1,10,8,9,"#a2d2e0","#6485ac"),
    grove:()=>land()+pine(-5,-4,0,1.12)+pine(6,-2,0,.84)+pine(-2,6,0,.7),
    hangout:()=>land()+house(-9,-6,16,11,10,"#fac487","#8957a9")+block(3,5,0,8,4,2,"#f1cd77"),
    school:()=>block(-10,-7,0,20,14,12,"#e4ad85")+block(-11,-8,12,22,16,2,"#7687a5")+block(-5,7,0,8,4,6,"#7cc0d7")+
      [0,5,10,15].map(i=>block(i-9,7.1,8,3,.2,2.5,"#576e8f")).join(""),
    ferry:()=>boat(true),sail:()=>boat(),prisma:()=>market("#64cb77"),market:()=>market("#ffa85d"),
    apartments:()=>land()+block(-8,-7,0,10,11,16,"#f4c996")+block(-9,-8,16,12,13,1.8,"#8395ac")+block(3,-1,0,7,9,10,"#b2d8e6")+
      [0,1,2].map(n=>block(-7,4.1,3+n*4,7,.25,1.5,"#72899e")).join(""),
    beach, hill:()=>land("#91af89")+block(-7,-4,0,14,9,4,"#adb3a0")+pine(-5,-3,4,.9)+pine(4,4,2,.8),
    oldtown:()=>land()+house(-10,-8,11,9,10,"#ffd891","#b4624c")+house(2,0,9,9,9,"#f7b19c","#886784"),
    manor:()=>land()+house(-8,-6,16,12,10,"#dbb8a2","#79798c")+block(-8,-7,5,5,5,12,"#e9cbb3")+block(-9,-8,17,7,7,2,"#8a8597"),
    tower,bridge:()=>bay()+block(-10,-6,0,4,10,6,"#dec5a4")+block(6,-6,0,4,10,6,"#dec5a4")+block(-12,-6,6,24,10,2,"#d1ac87")+block(-12,-6,8,24,.9,2.7,"#ece4bf")+block(-12,3,8,24,.9,2.7,"#ece4bf"),
    crown:()=>path("m13 19 14 7 10-17 11 17 15-10-6 28-35 3z","#fbc23e")+path("m13 19 14 7 10-17-4 30-11 8z","#ffda64")+path("m37 9 11 17 15-10-12 21-18 2z","#ffe793")+path("m22 42 36-4-1 7-34 4z","#eaa23e")+path("m34 30 4-5 5 4-4 6z","#58cdd6")+circle(13,18,3,"#ffe891")+circle(37,9,3,"#fff1ae")+circle(63,15,3,"#ffdb68"),
    chance:()=>path("m25 11 26 3 3 30-29 1-7-5z","#7863c8")+path("m19 8 29 4-3 32-29-4z","#ac97ff")+path("m22 11 22 3-2.6 26-22-3z","#c2b1ff")+
      line("M27 21c1-8 12-6 11 0-1 4-7 4-7 8","#503c86",3.9)+circle(30,34,2,"#503c86"),
    tax:()=>path("m22 8 5 2 4-3 5 3 4-3 5 3 5-2-2 34-6-2-4 3-5-3-5 3-7-3z","#ffdb9a")+line("m28 17 13 1m-13 5 10 1m-10 5 8 1","#ae7350",2.1)+circle(49,37,8,"#d58931")+circle(48,35,7,"#ffd668")+line("m47 32 2 1-1 5","#d29435",2),
    anchor:()=>line("M37 18v24m-9-17h18m-24 8c0 11 14 13 15 13 5-2 14-7 15-15M21 33l-4 3m5-4 4 2m26-3-4 1m4-1 2 4","#86c7eb",4)+circle(37,13,6,"#85c4e6")+circle(37,13,2.9,"#273c57"),
    start:()=>path("m7 29 24-19v9l29-2 4 5-2 14-30 3v9z","#4a9778")+path("M7 25 31 7v11l30-3-1 14-29 4v11z","#9cf797")+path("m9 25 22-18-1 6-14 12z","#d4ffba"),
    jail:()=>block(-8,-7,0,16,14,18,"#9eaec3")+block(-9,-8,18,18,16,3,"#c5d2dd")+block(-6,7.1,2,12,.2,13,"#394a62")+[-4,0,4].map(i=>block(i,7.4,2,1.3,.5,13,"#c4d2da")).join(""),
    gojail:()=>path("m13 31 9-16 15-7 18 6 6 10-12 7-15-2-13 8z","#6787d8")+path("m17 31 18-7 16 3 11-4-5 12-14 7-23-4z","#354a7e")+path("m28 17 7-2 4 4-3 6-6-2z","#ffda71")
  };
  const vehicles={
    car:()=>block(-9,-5,0,19,10,5,"#8d79ef")+block(-4,-4,5,9,8,5,"#b9adff")+block(-1,-4,8,5,8,2,"#d7e8f2")+
      circle(29,40,3.8,"#29334b")+circle(43,46,3.6,"#29334b")+circle(29,39.6,1.6,"#c8d3df")+circle(43,45.5,1.5,"#c8d3df"),
    boat:()=>line("M38 39V9","#d3c7a8",2)+path("m36 11-17 24 17-2z","#eaffdf")+path("m40 15 15 18-15-1z","#71dfcd")+path("m12 35 46-4-8 11-25 4z","#3bafad")+path("m12 35 46-4-11 5-23 4z","#afffdc"),
    hat:()=>block(-9,-7,0,18,14,3,"#ffc774")+block(-5,-4,3,10,9,11,"#f3a55d")+block(-5.3,-4.3,4,10.6,9.6,3,"#7b6178"),
    cat:()=>path("M19 26 18 10l13 8 12-1 13-9 1 17 3 7-9 12-17 5-15-8-4-9z","#ef93be")+path("m42 21 15-13v17l3 7-9 12-17 5 6-11z","#cd6caa")+path("m21 14 9 6-8 2zm27 5 6-6-1 9z","#ffc7d9")+circle(29,31,2,"#48375c")+circle(48,28,2,"#48375c")+path("m36 34 6-1-3 4z","#663b62")
  };
  // Paint the crew on a tighter canvas so their faces stay legible on a phone.
  const crew={
    pilot:{coat:"#a58bfa",skin:"#e9b18b",hat:path("M6 13Q3 3 14 4Q23 -1 30 7L27 12 13 14Z","#7862bc")+path("M9 12L27 9 31 12 17 15Z","#483e74")},
    sailor:{coat:"#4bc6b7",skin:"#b67d55",hat:path("M5 8Q6 1 16 3Q27 0 30 8L26 12H9Z","#fff2d6")+path("M8 11L27 9 28 13 10 15Z","#2b4952")},
    fisher:{coat:"#f7b348",skin:"#edbd92",hat:path("M7 11Q9 1 19 2Q25 2 28 12L32 16 3 15Z","#f6bd42")+path("M7 12Q18 14 28 11L32 16 3 15Z","#bd7927")},
    vendor:{coat:"#e890b7",skin:"#c68e69",hat:path("M6 15Q4 3 16 3Q28 1 29 15L25 13 21 9 9 16Z","#c75b91")+path("M26 8Q34 3 33 11L29 14 33 19 26 17Z","#ff9fca")}
  };
  function figure(person){
    return '<svg class="piece-art crew-art" viewBox="0 0 36 45" aria-hidden="true" focusable="false">'+
      '<ellipse cx="18" cy="41" rx="14" ry="3" fill="#15222a" opacity=".65"/>'+
      path("M9 33H16V41H6Q5 38 9 37ZM20 33H27L28 38Q32 38 31 41H20Z","#273b48")+
      path("M11 22Q17 19 23 22L29 26 32 33 28 35 24 30 25 36Q18 40 9 35L10 29 6 34 3 32 6 25Z",person.coat)+
      path("M12 22L17 25 24 21 21 28 15 27Z","#fff0d4")+
      path("M7 12Q7 7 17 7Q28 7 28 15L27 21Q24 26 17 25Q9 24 8 19Z",person.skin)+
      circle(17,17,1.4,"#332b32")+circle(24,16,1.4,"#332b32")+line("M19 21q2 1 4-1","#815040",1.3)+person.hat+'</svg>';
  }
  const cache=new Map();
  function art(key){
    if(cache.has(key))return cache.get(key);
    if(crew[key]){const svg=figure(crew[key]);cache.set(key,svg);return svg;}
    const model=models[key]||vehicles[key];
    const svg='<svg class="piece-art" viewBox="7 2 62 51" aria-hidden="true" focusable="false"><ellipse cx="38" cy="45" rx="21" ry="5" fill="#070e1c" opacity=".34"/>'+(model?model():"")+'</svg>';
    cache.set(key,svg);return svg;
  }
  window.KortteliArt=art;
})();
