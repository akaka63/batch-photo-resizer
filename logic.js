export function resizedDimensions(width,height,maxEdge) {
  const scale=Math.min(1,maxEdge/Math.max(width,height));
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))];
}

export function photoMime(bytes) {
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if ([137,80,78,71,13,10,26,10].every((byte,i)=>bytes[i]===byte))return 'image/png';
  if (String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';
  return null;
}
