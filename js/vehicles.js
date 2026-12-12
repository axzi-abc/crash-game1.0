// Paint just the selected vehicle once, at 2x resolution.
export function vehicle(mode){
 const [w,h]={drift:[360,126],wave:[350,124],sun:[160,216],orbit:[240,160],deep:[270,140],alpine:[316,130]}[mode];
 const image=document.createElement("canvas");
 image.width=w*2;image.height=h*2;
 const g=image.getContext("2d");
 g.scale(2,2);g.lineJoin="round";g.lineCap="round";
 const ink="#121735",white="#fffaf0",aqua="#48eaff",red="#ff3954",gold="#ffc635";
 function paint(d,color,line=0,edge=ink){
  const p=new Path2D(d);
  if(color){g.fillStyle=color;g.fill(p)}
  if(line){g.strokeStyle=edge;g.lineWidth=line;g.stroke(p)}
 }
 function circle(x,y,r,color,line=0){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill();
  if(line){g.strokeStyle=ink;g.lineWidth=line;g.stroke()}
 }
 function gradient(top,bottom,...colors){
  const fill=g.createLinearGradient(0,top,0,bottom);
  colors.forEach((v,i)=>fill.addColorStop(i/(colors.length-1),v));return fill;
 }
 const glass=gradient(18,76,"#95ffff","#2674ab","#171838");
 if(mode==="wave"){
  paint("M11 68L29 69 34 107 12 111 5 86Z",ink,3);
  paint("M12 72L24 74 28 88 9 84Z",red);
  paint("M60 67L71 26 132 18 153 23 85 34 84 68Z",white,4);
  paint("M82 28L56 11 109 18 133 20Z",red,3);
  paint("M90 64L108 38Q175 18 227 60Z",glass,5);
  paint("M124 37L114 61H144L157 33Z",aqua);
  paint("M173 38L191 60H212Z",white);
  paint("M27 67L98 59 131 49Q180 56 229 55L343 41Q304 89 226 106L57 115 30 95Z",gradient(51,110,white,"#dffaff","#5ba8e9"),5);
  paint("M32 80Q165 83 331 50Q288 91 220 104L59 112 34 95Z","#164bbc");
  paint("M45 95Q176 106 301 69Q259 101 207 104L60 112Z",ink);
  paint("M27 68L119 66 91 78 231 63 119 89 143 76 31 88Z",red);
  paint("M57 114L223 105Q288 90 340 44",null,4,ink);
  paint("M51 92L103 87M250 58L320 48",null,3,white);
  for(let i=0;i<3;i++)circle(169+i*20,63-i,4,ink);
 }
 if(mode==="drift"){
  // Rear-engine coupe, swan-neck wing and flared arches.
  paint("M38 61L46 20 60 17 51 58H74L83 17 96 16 87 56Z",ink,3);
  paint("M5 8L104 12 111 21 9 24Z",ink,4);
  paint("M9 10L32 11 26 23H9Z",red);
  paint("M12 88L18 60 64 48C102 38 114 12 167 15Q206 12 253 54Q301 55 331 72L348 92 346 103 29 106Z",gradient(15,107,"#ffffff","#e5faff","#8ba4d7","#495385"),5);
  paint("M86 52Q147 -7 205 31L239 55Z",glass,4);
  paint("M136 24L142 52 128 51ZM183 24L223 56 210 56Z",ink);
  paint("M142 29L154 23 171 23 150 50 144 50Z","#ecffff80");
  paint("M21 62Q78 38 111 70L216 66 256 56 293 58 256 64 211 81 118 84 83 67Z",white);
  paint("M15 83L106 89 223 85 250 76 312 77 346 91 345 100 19 101Z",red);
  paint("M105 99L231 96 247 103 110 107ZM299 104L311 87 326 87 322 98 352 99 356 106 300 108ZM9 84L40 86 43 107 18 102Z",ink);
  paint("M18 61L60 57 43 68 17 69Z",red,2);
  paint("M307 66Q316 60 335 77Q326 84 308 76Z",aqua,3);
  paint("M249 56L282 58 272 63 246 62ZM102 62L134 66 116 84ZM245 68L273 64 262 73Z",ink);
  paint("M205 55L212 46 227 47 223 57Z",red,3);
  paint("M129 72H145M24 96H36",null,3,ink);
  g.fillStyle=white;g.font="italic 900 11px sans-serif";g.fillText("GT3 RS",149,97);
  for(const x of [76,270]){
   circle(x,90,35,ink);circle(x,92,27,"#313354",2);circle(x,92,22,red);circle(x,92,18,ink);
   circle(x+6,91,9,gold);circle(x,92,12,"#4f536b");circle(x,92,4,white);
  }
 }
 if(mode==="deep"){
  paint("M59 66L19 42 21 106 68 93ZM91 54V28H151L163 53Z","#ff7640",5);
  paint("M111 28V8H137V17H123V28Z",gold,4);
  paint("M26 76Q62 34 178 38C286 34 286 126 186 127Q69 127 26 76Z",gradient(38,128,"#fff399",gold,"#ff7b32","#b83349"),6);
  paint("M67 62Q123 40 188 47",null,5,white);
  for(const x of [98,140,201]){
   const r=x===201?32:17;
   circle(x,81,r,white,4);circle(x,81,r-6,glass,3);circle(x-4,76,r*.2,aqua);
  }
  circle(254,81,9,white,3);
  paint("M7 56L18 76 8 96Z",aqua,4);
 }
 if(mode==="sun"){
  paint("M49 134L68 187H92L112 134Z",null,5);
  paint("M61 177H99L95 210H66Z","#de7138",5);
  paint("M66 183H94",null,5,gold);
  paint("M64 156C-32 64 4 5 80 5S192 64 96 156Z",gradient(5,155,"#ffbc47",red,"#971755"),5);
  paint("M67 153C9 58 35 9 80 8C125 9 151 58 93 153Z","#fff4bf");
  paint("M75 154Q44 19 80 8Q116 19 85 154Z",red);
  paint("M59 145H101L95 159H65Z",gold,4);
  circle(43,38,9,"#ffffffa6");
 }
 if(mode==="orbit"){
  paint("M80 78Q39 70 7 125L76 111 92 151Q129 142 132 89Z",red,5);
  paint("M41 109Q130 8 232 7Q201 102 66 134Z",gradient(10,131,white,"#dcffff","#8184d5"),5);
  paint("M167 18Q198 7 232 7Q222 35 200 59Z",red,4);
  circle(145,60,24,ink);circle(145,60,19,aqua);circle(149,63,14,"#3065bd");circle(139,53,6,white);
  paint("M40 104L70 135 50 149 24 121Z",gold,5);
  paint("M110 83L46 118 99 107Z",red,3);
 }
 if(mode==="alpine"){
  paint("M110 72L94 10 126 10 193 68M52 77L6 17 42 15 90 72Z",red,5);
  paint("M137 64Q172 2 229 58Z",glass,5);
  paint("M9 65L204 50Q280 44 286 73Q273 103 195 97L12 77Z",gradient(53,99,white,gold,"#fe6134"),5);
  paint("M29 70L239 64 199 76Z",red);
  paint("M201 74L112 125 71 121 152 77Z",red,4);
  paint("M278 60L306 73 278 85Z",gold,4);
  circle(241,72,8,ink);
 }
 return image;
}
