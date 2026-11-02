import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const db = new PrismaClient();
async function main() {
  const services = [
    ['Haircut','Classic to contemporary styles, crafted for you.',399,45,'HAIR',''],
    ['Beard Styling','Shape, trim and style your beard with precision.',299,30,'BEARD',''],
    ['Facial','Deep cleansing and skin rejuvenation for a fresh look.',699,60,'SKINCARE',''],
    ['Hair Spa','Nourish, repair and bring life back to your hair.',899,60,'HAIR',''],
    ['Hair Color','Premium hair color using salon grade products.',1499,90,'COLOR',''],
    ['Grooming Combo','A considered combination for a complete refresh.',999,90,'COMBO','']
  ];
  for (let i=0;i<services.length;i++) { const [name,description,price,durationMinutes,category] = services[i]; await db.service.upsert({where:{id:`seed-${i}`},update:{},create:{id:`seed-${i}`,name:String(name),description:String(description),price:Number(price),durationMinutes:Number(durationMinutes),category:String(category),displayOrder:i}}); }
  const username = process.env.ADMIN_USERNAME || 'admin'; const password = process.env.ADMIN_PASSWORD;
  if (password) await db.adminUser.upsert({where:{username},update:{},create:{username,name:'Salon Admin',passwordHash:await bcrypt.hash(password,12)}});
  await db.salonSettings.upsert({where:{id:'default'},update:{},create:{id:'default'}});
}
main().finally(()=>db.$disconnect());
