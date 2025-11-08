
import React, { useEffect, useMemo, useState } from 'react'
import { BrowserRouter, Routes, Route, Link, useNavigate } from 'react-router-dom'
import { apiGet, apiPost, apiDelete, apiPut } from './api'

function Currency({ value }) { return <span>₹{(value/1).toLocaleString('en-IN')}</span> }

function Header({ cart }) {
  const count = useMemo(() => cart.items.reduce((s, i) => s + i.qty, 0), [cart.items])
  return (
    <header style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'12px 0'}}>
      <Link to="/" style={{textDecoration:'none', color:'#0f172a', fontWeight:800, fontSize:20}}>Vibe Commerce</Link>
      <Link to="/cart" style={{textDecoration:'none'}}>
        <button aria-label="Cart" title="Cart" style={{border:'none', borderRadius:12, padding:'10px 12px', cursor:'pointer', background:'#111827', color:'white'}}>
          🛒 Cart ({count})
        </button>
      </Link>
    </header>
  )
}

function ProductCard({ p, onAdd }) {
  return (
    <div className="card">
      <img src={p.image} alt={p.name} />
      <div className="row" style={{marginTop:8}}>
        <div>
          <div style={{fontWeight:700}}>{p.name}</div>
          <div className="price"><Currency value={p.price} /></div>
        </div>
        <button onClick={() => onAdd(p.id)}>Add to Cart</button>
      </div>
    </div>
  )
}

function ProductsPage({ products, onAdd }) {
  return (
    <>
      <div style={{color:'#475569', marginBottom:12}}>Mock E-Com Cart</div>
      <div className="grid" style={{marginBottom:20}}>
        {products.map(p => <ProductCard key={p.id} p={p} onAdd={onAdd} />)}
      </div>
    </>
  )
}

function CartView({ cart, onRemove, onUpdateQty, onCheckout }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState({})

  function validate() {
    const e = {}
    if (!name.trim()) e.name = 'Name is required'
    if (!email.trim()) e.email = 'Email is required'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'Enter a valid email'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  return (
    <div className="cart">
      <h3 style={{marginTop:0}}>Your Cart</h3>
      {cart.items.length === 0 && <div>Your cart is empty.</div>}
      {cart.items.map(item => (
        <div key={item.id} className="cart-row">
          <div style={{display:'flex', alignItems:'center', gap:8}}>
            <img src={item.image} alt="" style={{width:48, height:36, objectFit:'cover', borderRadius:8, border:'1px solid #e5e7eb'}} />
            <span>{item.name}</span>
          </div>
          <div><Currency value={item.price} /></div>
          <div style={{display:'flex', gap:6}}>
            <button className="ghost" onClick={() => onUpdateQty(item.id, Math.max(1, item.qty - 1))}>-</button>
            <div style={{minWidth:24, textAlign:'center'}}>{item.qty}</div>
            <button className="ghost" onClick={() => onUpdateQty(item.id, item.qty + 1)}>+</button>
          </div>
          <div>
            <button className="ghost" onClick={() => onRemove(item.id)}>🗑️</button>
          </div>
        </div>
      ))}

      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:12}}>
        <strong>Total</strong>
        <strong><Currency value={cart.total} /></strong>
      </div>

      <form className="row" style={{gap:8, marginTop:12, flexWrap:'wrap'}} onSubmit={e => { e.preventDefault(); if (validate()) onCheckout({ name, email }); }}>
        <input placeholder="Name *" value={name} onChange={e=>setName(e.target.value)} />
        <input placeholder="Email *" value={email} onChange={e=>setEmail(e.target.value)} />
        <button disabled={cart.items.length===0}>Checkout</button>
      </form>
      <div style={{color:'#b91c1c', marginTop:6}}>
        {errors.name && <div>• {errors.name}</div>}
        {errors.email && <div>• {errors.email}</div>}
      </div>
    </div>
  )
}

function InvoiceView({ receipt, onClose }) {
  if (!receipt) return null
  const { id, name, email, timestamp, total, pdfUrl } = receipt
  return (
    <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', display:'grid', placeItems:'center'}} onClick={onClose}>
      <div className="invoice" onClick={e=>e.stopPropagation()}>
        <h3 style={{marginTop:0}}>Invoice</h3>
        <div><strong>Invoice No:</strong> {id}</div>
        <div><strong>Name:</strong> {name}</div>
        <div><strong>Email:</strong> {email}</div>
        <div><strong>Date:</strong> {new Date(timestamp).toLocaleString()}</div>
        <div style={{marginTop:8}}><strong>Total:</strong> <Currency value={total} /></div>
        <div className="no-print" style={{display:'flex', gap:8, marginTop:12, justifyContent:'flex-end'}}>
          <a href={pdfUrl} target="_blank" rel="noreferrer"><button>Download PDF</button></a>
          <button onClick={() => window.print()}>Print</button>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

function AppShell({ children, cart }) {
  return (
    <div className="container">
      <Header cart={cart} />
      {children}
    </div>
  )
}

function AppInner() {
  const [products, setProducts] = useState([])
  const [cart, setCart] = useState({ items: [], total: 0 })
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState(null)

  async function load() {
    try {
      const [p, c] = await Promise.all([apiGet('/api/products'), apiGet('/api/cart')])
      setProducts(p)
      setCart(c)
    } catch (e) {
      setError('Failed to load. Is backend running on port 5000? MongoDB started?')
    }
  }
  useEffect(() => { load() }, [])

  async function addToCart(productId) {
    try {
      const next = await apiPost('/api/cart', { productId, qty: 1 })
      setCart(next)
    } catch (e) { setError('Could not add to cart') }
  }
  async function removeFromCart(id) {
    try {
      const next = await apiDelete('/api/cart/' + id)
      setCart(next)
    } catch (e) { setError('Could not remove item') }
  }
  async function updateQty(id, qty) {
    try {
      const next = await apiPut('/api/cart/' + id, { qty })
      setCart(next)
    } catch (e) { setError('Could not update quantity') }
  }
  async function checkout({ name, email }) {
    try {
      const body = { cartItems: cart.items.map(i => ({ id: i.id, productId: i.productId, qty: i.qty })), name, email }
      const { receipt } = await apiPost('/api/checkout', body)
      setReceipt(receipt)
      await load()
    } catch (e) { setError('Checkout failed') }
  }

  return (
    <AppShell cart={cart}>
      {error && <div className="error">{error}</div>}
      <Routes>
        <Route path="/" element={<ProductsPage products={products} onAdd={addToCart} />} />
        <Route path="/cart" element={<CartView cart={cart} onRemove={removeFromCart} onUpdateQty={updateQty} onCheckout={checkout} />} />
      </Routes>
      <InvoiceView receipt={receipt} onClose={() => setReceipt(null)} />
    </AppShell>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppInner />
    </BrowserRouter>
  )
}
