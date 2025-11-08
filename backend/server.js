
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import fs from 'fs';
import PDFDocument from 'pdfkit';

dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

app.use('/images', express.static(path.join(__dirname, 'images')));
app.use('/invoices', express.static(path.join(__dirname, 'invoices')));

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vibe_commerce';
await mongoose.connect(MONGO_URI, { dbName: 'vibe_commerce' });

const productSchema = new mongoose.Schema({
  name: { type: String, required: true },
  price: { type: Number, required: true },
  image: String
}, { timestamps: true });
const Product = mongoose.model('Product', productSchema);

const cartItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  qty: { type: Number, required: true, min: 1 }
}, { timestamps: true });
const CartItem = mongoose.model('CartItem', cartItemSchema);

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: { type: String, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true },
  items: [{ name: String, price: Number, qty: Number, subtotal: Number }],
  total: Number,
  pdfPath: String,
}, { timestamps: true });
const Invoice = mongoose.model('Invoice', invoiceSchema);

async function seedProducts() {
  const count = await Product.countDocuments();
  if (count === 0) {
    const seed = JSON.parse(await fs.promises.readFile(path.join(__dirname, 'products.json'), 'utf-8'));
    await Product.insertMany(seed.map(p => ({ name: p.name, price: p.price, image: p.image })));
    console.log('Seeded products.');
  }
}
await seedProducts();

app.get('/api/products', async (req, res) => {
  const items = await Product.find({}).sort({ _id: 1 });
  res.json(items.map(p => ({ id: p._id, name: p.name, price: p.price, image: p.image })));
});

async function getCart() {
  const docs = await CartItem.find({}).populate('productId');
  const items = docs.map(d => ({
    id: d._id, productId: d.productId._id, name: d.productId.name, price: d.productId.price, image: d.productId.image, qty: d.qty
  }));
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  return { items, total };
}

app.get('/api/cart', async (req, res) => {
  const cart = await getCart();
  res.json(cart);
});

app.post('/api/cart', async (req, res) => {
  try {
    const { productId, qty } = req.body || {};
    if (!productId || !qty || qty <= 0) return res.status(400).json({ error: 'productId and qty (>0) required' });
    const existing = await CartItem.findOne({ productId });
    if (existing) { existing.qty += qty; await existing.save(); }
    else { await CartItem.create({ productId, qty }); }
    res.status(201).json(await getCart());
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to add to cart' });
  }
});

app.put('/api/cart/:id', async (req, res) => {
  try {
    const { qty } = req.body || {};
    if (!qty || qty <= 0) return res.status(400).json({ error: 'qty (>0) required' });
    await CartItem.findByIdAndUpdate(req.params.id, { qty });
    res.json(await getCart());
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update cart item' });
  }
});

app.delete('/api/cart/:id', async (req, res) => {
  try {
    await CartItem.findByIdAndDelete(req.params.id);
    res.json(await getCart());
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to remove cart item' });
  }
});

function createInvoicePDF({ invoiceNumber, name, email, items, total }) {
  const invoicesDir = path.join(__dirname, 'invoices');
  if (!fs.existsSync(invoicesDir)) fs.mkdirSync(invoicesDir);
  const filePath = path.join(invoicesDir, `${invoiceNumber}.pdf`);

  const doc = new PDFDocument({ margin: 50 });
  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  doc.fontSize(20).text('Vibe Commerce');
  doc.moveDown(0.2);
  doc.fontSize(12).text('Mock E-Com Cart Invoice');
  doc.moveDown(1);

  doc.fontSize(12).text(`Invoice No: ${invoiceNumber}`);
  doc.text(`Date: ${new Date().toLocaleString()}`);
  doc.moveDown(1);

  doc.fontSize(14).text('Billed To', { underline: true });
  doc.fontSize(12).text(`Name: ${name}`);
  doc.text(`Email: ${email}`);
  doc.moveDown(1);

  doc.fontSize(12);
  doc.text('Item', 50, doc.y, { continued: true });
  doc.text('Qty', 300, doc.y, { width: 50, align: 'right', continued: true });
  doc.text('Price', 360, doc.y, { width: 80, align: 'right', continued: true });
  doc.text('Subtotal', 450, doc.y, { width: 100, align: 'right' });
  doc.moveDown(0.5);
  doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
  doc.moveDown(0.5);

  items.forEach(it => {
    doc.text(it.name, 50, doc.y, { continued: true });
    doc.text(String(it.qty), 300, doc.y, { width: 50, align: 'right', continued: true });
    doc.text(`₹${it.price}`, 360, doc.y, { width: 80, align: 'right', continued: true });
    doc.text(`₹${it.subtotal}`, 450, doc.y, { width: 100, align: 'right' });
    doc.moveDown(0.5);
  });

  doc.moveDown(0.5);
  doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
  doc.moveDown(0.5);
  doc.fontSize(14).text(`Total: ₹${total}`, { align: 'right' });

  doc.end();
  return new Promise(resolve => { stream.on('finish', () => resolve(filePath)); });
}

app.post('/api/checkout', async (req, res) => {
  try {
    const { cartItems, name, email } = req.body || {};
    if (!Array.isArray(cartItems) || cartItems.length === 0) return res.status(400).json({ error: 'cartItems required' });
    if (!name || !email) return res.status(400).json({ error: 'name and email are required' });

    const cart = await getCart();
    if (cart.items.length === 0) return res.status(400).json({ error: 'Cart is empty' });

    const items = cart.items.map(i => ({ name: i.name, price: i.price, qty: i.qty, subtotal: i.price * i.qty }));
    const total = items.reduce((s, i) => s + i.subtotal, 0);
    const invoiceNumber = 'INV-' + Date.now();

    const Invoice = mongoose.model('Invoice');
    const inv = await Invoice.create({ invoiceNumber, name, email, items, total });
    const pdfPath = await createInvoicePDF({ invoiceNumber, name, email, items, total });
    inv.pdfPath = pdfPath;
    await inv.save();

    await mongoose.model('CartItem').deleteMany({});

    const base = process.env.BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
    res.json({ receipt: { id: invoiceNumber, total, name, email, timestamp: new Date().toISOString(), pdfUrl: `${base}/invoices/${invoiceNumber}.pdf` } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Checkout failed' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Backend listening on port ${PORT}`));
