import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { app } from '../server/src/index.js';

describe('API validation and authorization',()=>{
  let base:string;let server:ReturnType<typeof app.listen>;
  beforeAll(async()=>{server=app.listen(0);await new Promise<void>(resolve=>server.once('listening',resolve));const address=server.address();if(!address||typeof address==='string')throw new Error('Test server did not start');base=`http://127.0.0.1:${address.port}`;});
  afterAll(()=>server?.close());
  it('rejects invalid booking details before database access',async()=>{const response=await fetch(`${base}/api/bookings`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerName:'A',customerPhone:'bad',serviceIds:[],date:'yesterday',time:'99:99'})});expect(response.status).toBe(400);});
  it('blocks unauthorized admin API requests',async()=>{const response=await fetch(`${base}/api/admin/stats`);expect(response.status).toBe(401);});
});

const enabled=Boolean(process.env.DATABASE_URL);
describe.skipIf(!enabled)('salon API workflows (requires a disposable PostgreSQL database)',()=>{
  const db=new PrismaClient();
  let base='',cookie='',serviceId='',adminId='',server:ReturnType<typeof app.listen>;
  let previousSettings:any=null;
  const testPhone='+919999000001';
  const futureDate=()=>{const d=new Date();d.setDate(d.getDate()+14);return d.toISOString().slice(0,10)};
  const request=(path:string,init:RequestInit={})=>fetch(`${base}/api${path}`,{...init,headers:{...(init.body instanceof FormData?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{}),...init.headers}});
  const book=(date:string,time:string,overrides:Record<string,unknown>={})=>request('/bookings',{method:'POST',body:JSON.stringify({customerName:'Test Customer',customerPhone:testPhone,serviceIds:[serviceId],date,time,...overrides})});

  beforeAll(async()=>{
    server=app.listen(0);await new Promise<void>(resolve=>server.once('listening',resolve));const address=server.address();if(!address||typeof address==='string')throw new Error('Test server did not start');base=`http://127.0.0.1:${address.port}`;
    previousSettings=await db.salonSettings.findUnique({where:{id:'default'}});
    await db.salonSettings.upsert({where:{id:'default'},update:{openingHours:Object.fromEntries(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d=>[d,{open:'00:00',close:'23:59'}])),holidays:[],slotIntervalMinutes:30,capacity:1,leadTimeMinutes:0},create:{id:'default',openingHours:Object.fromEntries(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d=>[d,{open:'00:00',close:'23:59'}])),holidays:[],slotIntervalMinutes:30,capacity:1,leadTimeMinutes:0}});
    const service=await db.service.create({data:{name:`Test cut ${Date.now()}`,description:'test only',price:100,durationMinutes:30,category:'HAIR'}});serviceId=service.id;
    const username=`test-${Date.now()}`;const admin=await db.adminUser.create({data:{username,passwordHash:await bcrypt.hash('test-only-password',4)}});adminId=admin.id;
    const login=await fetch(`${base}/api/admin/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password:'test-only-password'})});cookie=login.headers.get('set-cookie')?.split(';')[0]||'';
  },30000);
  afterAll(async()=>{await db.booking.deleteMany({where:{customerPhone:testPhone}});await db.notification.deleteMany({where:{title:{startsWith:'TEST '}}});await db.galleryImage.deleteMany({where:{caption:{startsWith:'TEST '}}});if(serviceId)await db.service.deleteMany({where:{id:serviceId}});if(adminId)await db.adminUser.deleteMany({where:{id:adminId}});if(previousSettings)await db.salonSettings.update({where:{id:'default'},data:{salonName:previousSettings.salonName,ownerName:previousSettings.ownerName,ownerBio:previousSettings.ownerBio,address:previousSettings.address,mapUrl:previousSettings.mapUrl,contactPhone:previousSettings.contactPhone,instagramUrl:previousSettings.instagramUrl,facebookUrl:previousSettings.facebookUrl,whatsappUrl:previousSettings.whatsappUrl,openingHours:previousSettings.openingHours,closedDay:previousSettings.closedDay,slotIntervalMinutes:previousSettings.slotIntervalMinutes,capacity:previousSettings.capacity,leadTimeMinutes:previousSettings.leadTimeMinutes,holidays:previousSettings.holidays}});else await db.salonSettings.deleteMany({where:{id:'default'}});server?.close();await db.$disconnect();},30000);

  it('creates a booking for an available appointment',async()=>{const response=await book(futureDate(),'09:00');expect(response.status).toBe(201);const result=await response.json();expect(result.status).toBe('CONFIRMED');expect(result.totalPrice).toBe(100);});
  it('rejects an overlapping booking',async()=>{const day=futureDate();expect((await book(day,'10:00')).status).toBe(201);expect((await book(day,'10:00',{customerPhone:'+919999000002'})).status).toBe(409);});
  it('allows only one of two simultaneous requests to claim a slot',async()=>{const responses=await Promise.all([book(futureDate(),'11:00',{customerPhone:'+919999000003'}),book(futureDate(),'11:00',{customerPhone:'+919999000004'})]);expect(responses.map(r=>r.status).sort()).toEqual([201,409]);});
  it('releases a cancelled appointment from availability',async()=>{const day=futureDate();const created=await (await book(day,'12:00')).json();expect((await request(`/admin/bookings/${created.id}`,{method:'PATCH',body:JSON.stringify({status:'CANCELLED'})})).status).toBe(200);const available=await (await request(`/availability?date=${day}&serviceIds=${serviceId}`)).json();expect(available.slots).toContain('12:00');});
  it('keeps a custom time request pending',async()=>{const response=await book(futureDate(),'13:00',{customTimeRequest:true});expect(response.status).toBe(201);expect((await response.json()).status).toBe('PENDING');});
  it('reflects admin price changes in the public service catalogue',async()=>{await request(`/admin/services/${serviceId}`,{method:'PATCH',body:JSON.stringify({price:250})});const services=await (await request('/services')).json() as any[];expect(services.find(s=>s.id===serviceId)?.price).toBe(250);});
  it('publishes notifications to the public customer endpoint',async()=>{const title=`TEST ${Date.now()}`;await request('/admin/announcements',{method:'POST',body:JSON.stringify({title,message:'A test salon notice.'})});const publicNotices=await (await request('/announcements')).json() as any[];expect(publicNotices.some(n=>n.title===title)).toBe(true);});
  it('does not allow unauthenticated access to admin endpoints',async()=>{const response=await fetch(`${base}/api/admin/stats`);expect(response.status).toBe(401);});
  it('rejects invalid booking input',async()=>{const response=await request('/bookings',{method:'POST',body:JSON.stringify({customerName:'A',customerPhone:'bad',serviceIds:[],date:'yesterday',time:'99:99'})});expect(response.status).toBe(400);});
  it('returns saved booking details by confirmation reference',async()=>{const created=await (await book(futureDate(),'14:00')).json();const confirmation=await request(`/bookings/confirmation/${created.reference}`);expect(confirmation.status).toBe(200);expect((await confirmation.json()).customerName).toBe('Test Customer');});
  it.skipIf(!process.env.CLOUDINARY_CLOUD_NAME)('publishes an uploaded image into its chosen customer gallery category',async()=>{const form=new FormData();form.append('category','OTHER');form.append('caption',`TEST ${Date.now()}`);form.append('image',new Blob([new Uint8Array([137,80,78,71,13,10,26,10])],{type:'image/png'}),'test.png');const uploaded=await request('/admin/gallery',{method:'POST',body:form});expect(uploaded.status).toBe(201);const item=await uploaded.json();const images=await (await request('/gallery?category=OTHER')).json() as any[];expect(images.some(i=>i.id===item.id)).toBe(true);});
});
