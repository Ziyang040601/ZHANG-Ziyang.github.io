// The village descends with the tower. Reveal the night sky above its feathered edge.
function winterView(canvas){
 const g=canvas.getContext('2d'),land=new Image(),portrait=new Image();
 land.src='valley.png';
 portrait.src='alpine.png';
 let last='';
 return (width,height,progress)=>{
  const ratio=Math.min(devicePixelRatio||1,2,2000/Math.max(width,height));
  const w=Math.round(width*ratio),h=Math.round(height*ratio);
  const background=w<h?portrait:land;
  const shift=Math.round(h*progress*1.1),ready=background.naturalWidth>0;
  const key=[w,h,shift,ready].join();
  if(last===key)return;
  last=key;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  g.clearRect(0,0,w,h);
  if(ready){
   const size=w;
   g.drawImage(background,(w-size)/2,shift,size,h);
   if(shift>0){
    const mask=g.createLinearGradient(0,shift,0,shift+h*.17);
    mask.addColorStop(0,'transparent');mask.addColorStop(1,'black');
    g.globalCompositeOperation='destination-in';g.fillStyle=mask;g.fillRect(0,0,w,h);
    g.globalCompositeOperation='source-over';
   }
  }
  g.globalCompositeOperation='destination-over';
  g.fillStyle='#fff4ce';
  for(let i=1;i<=155;i++){
   const x=(i*.618034%1)*w,y=(Math.sin(42*i)*.55-.48)*h+shift*.95,r=ratio*(i%5===1?1.6:.76);
   g.fillRect(x-r,y-r,r*2,r*2);
   if(i%12===0){g.fillRect(x-.5,y-4*r,1,8*r);g.fillRect(x-4*r,y-.5,8*r,1)}
  }
  const sky=g.createLinearGradient(0,shift-h*1.1,0,shift+h*.17);
  sky.addColorStop(0,'#10182f');sky.addColorStop(.45,'#203955');sky.addColorStop(.8,'#145051');sky.addColorStop(1,'#173d35');
  g.fillStyle=sky;g.fillRect(0,0,w,h);g.globalCompositeOperation='source-over';
 };
}
