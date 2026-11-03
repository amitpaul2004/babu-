import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Service, AdminUser, SalonSettings } from './models.js';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Set MONGODB_URI before seeding the database.');
  await mongoose.connect(uri);
  console.log('Connected to MongoDB');

  const services: [string, string, number, number, string][] = [
    ['Haircut', 'Classic to contemporary styles, crafted for you.', 399, 45, 'HAIR'],
    ['Beard Styling', 'Shape, trim and style your beard with precision.', 299, 30, 'BEARD'],
    ['Facial', 'Deep cleansing and skin rejuvenation for a fresh look.', 699, 60, 'SKINCARE'],
    ['Hair Spa', 'Nourish, repair and bring life back to your hair.', 899, 60, 'HAIR'],
    ['Hair Color', 'Premium hair color using salon grade products.', 1499, 90, 'COLOR'],
    ['Grooming Combo', 'A considered combination for a complete refresh.', 999, 90, 'COMBO'],
  ];

  for (let i = 0; i < services.length; i++) {
    const [name, description, price, durationMinutes, category] = services[i];
    await Service.findOneAndUpdate(
      { name },
      { $setOnInsert: { name, description, price, durationMinutes, category, displayOrder: i } },
      { upsert: true },
    );
    console.log(`  Service: ${name}`);
  }

  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  if (password) {
    await AdminUser.findOneAndUpdate(
      { username },
      { $setOnInsert: { username, name: 'Salon Admin', passwordHash: await bcrypt.hash(password, 12) } },
      { upsert: true },
    );
    console.log(`  Admin user: ${username}`);
  }

  await SalonSettings.findOneAndUpdate(
    { _id: 'default' },
    { $setOnInsert: { _id: 'default' } },
    { upsert: true },
  );
  console.log('  Salon settings: default');

  await mongoose.disconnect();
  console.log('Seed complete.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
