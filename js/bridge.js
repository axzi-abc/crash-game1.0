// All structural elements and hit areas share the same projection.
export function buildBridge(root, makeTile) {
  const edges = [107, 151, 200, 256, 320, 394, 482];
  const extent = y => 62 + (y - edges[0]) * .295;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 400 500");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  let steel = "";
  for (const sign of [-1, 1]) {
    const rail = y => 200 + sign * (extent(y) + 3);
    const line = (x, y, endX, endY, width, color) =>
      '<line x1="'+x+'" y1="'+y+'" x2="'+endX+'" y2="'+endY+'" stroke="'+color+'" stroke-width="'+width+'"/>';
    const beam = (x,y,x2,y2,width) => {
      steel += line(x,y,x2,y2,width,"#0b1821");
      steel += line(x-1,y,x2-1,y2,width*.54,"#687881");
      steel += line(x-2,y,x2-2,y2,1.3,"#f7d8a1");
    };
    beam(rail(100),100,rail(510),510,10);
    beam(200+sign*5,100,200+sign*14,510,6);
    for (const y of edges) {
      const x = rail(y);
      const top = y - 25 - (y-107)*.14;
      beam(x,y,x+sign*5,top,5);
      steel += line(x-4,top,x+4,top,3,"#ffcb78");
      steel += line(x,y,200+sign*5,y,6,"#13252e");
      steel += line(x,y-2,200+sign*5,y-2,1.5,"#a4b8b8");
    }
    beam(rail(107)+sign*5,82,rail(535)+sign*5,450,4);
    beam(rail(107)+sign*3,96,rail(535)+sign*3,497,2);
  }
  svg.innerHTML = '<path fill="#243336" stroke="#e9c18c" d="M142 97H258L266 107H134Z"/>'+steel;
  root.append(svg);
  const rows = [];
  for(let i=0;i<edges.length-1;i++){
    const step = edges.length-2-i;
    const top = edges[i], bottom = edges[i+1];
    const row = document.createElement("div");
    row.className = "bridge-row";
    row.style.top = top/5+"%";
    row.style.height = (bottom-top)/5+"%";
    row.style.width = extent(bottom)/2+"%";
    row.style.setProperty("--inset", (1-extent(top)/extent(bottom))*106+"%");
    const pair = [0,1].map(side => makeTile(side,step));
    row.append(...pair);
    root.append(row);
    rows[step] = pair;
  }
  return rows;
}
const preview = document.querySelector(".valley .path");
if (preview) buildBridge(preview, () => document.createElement("i"));
