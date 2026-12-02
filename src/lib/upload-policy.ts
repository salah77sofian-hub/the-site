export const MAX_ATTACHMENT_BYTES=10*1024*1024;
export function validAttachment(type:string,size:number,maxMb=10){return size>0 && size<=Math.min(maxMb,10)*1024*1024 && ['image/png','image/jpeg','image/webp','application/pdf','text/plain','application/zip','application/x-zip-compressed'].includes(type);}
