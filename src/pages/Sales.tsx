import { useState, useEffect, FormEvent } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  doc, 
  serverTimestamp,
  orderBy,
  runTransaction
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Product, Sale, OperationType } from '../types';
import { handleFirestoreError } from '../lib/error-handler';
import { Plus, Search, Calendar, Package, ArrowUpRight, ArrowDownLeft, X, ShoppingCart, Download } from 'lucide-react';
import { formatCurrency, formatDate, cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

export function Sales() {
  const { user } = useAuth();
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // New Sale Form
  const [newSale, setNewSale] = useState({
    productId: '',
    quantity: '1',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) return;

    const salesQuery = query(
      collection(db, 'sales'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc')
    );

    const productsQuery = query(
      collection(db, 'products'),
      where('userId', '==', user.uid)
    );

    const unsubSales = onSnapshot(salesQuery, (snapshot) => {
      setSales(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sale)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sales');
    });

    const unsubProducts = onSnapshot(productsQuery, (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'products');
    });

    return () => {
      unsubSales();
      unsubProducts();
    };
  }, [user]);

  const handleExportCSV = () => {
    if (sales.length === 0) return;

    const headers = ['Date', 'Product Name', 'Quantity', 'Total Price', 'Profit'];
    const rows = sales.map(s => [
      formatDate(s.date),
      `"${s.productName.replace(/"/g, '""')}"`, // Handle names with commas
      s.quantity,
      s.totalPrice.toFixed(2),
      s.profit.toFixed(2)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `sales_report_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRecordSale = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;
    setSubmitting(true);

    const product = products.find(p => p.id === newSale.productId);
    if (!product) return;

    const qty = parseInt(newSale.quantity);
    if (qty > product.stock) {
      alert('Insufficient stock!');
      setSubmitting(false);
      return;
    }

    try {
      await runTransaction(db, async (transaction) => {
        const productRef = doc(db, 'products', product.id);
        const productSnap = await transaction.get(productRef);
        
        if (!productSnap.exists()) throw new Error("Product does not exist!");
        
        const currentStock = productSnap.data().stock;
        if (currentStock < qty) throw new Error("Insufficient stock!");

        // Update product stock
        transaction.update(productRef, {
          stock: currentStock - qty
        });

        // Record sale
        const totalPrice = product.sellingPrice * qty;
        const profit = (product.sellingPrice - product.costPrice) * qty;
        
        const saleRef = doc(collection(db, 'sales'));
        transaction.set(saleRef, {
          userId: user.uid,
          productId: product.id,
          productName: product.name,
          quantity: qty,
          totalPrice,
          profit,
          date: serverTimestamp(),
          createdAt: serverTimestamp()
        });
      });

      setIsModalOpen(false);
      setNewSale({ productId: '', quantity: '1' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'sales/products');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedProduct = products.find(p => p.id === newSale.productId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sales History</h1>
          <p className="text-gray-500">Track your transactions and revenue</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExportCSV}
            disabled={sales.length === 0}
            className="flex items-center justify-center gap-2 bg-white border border-gray-200 text-gray-600 px-4 py-2 rounded-lg font-medium hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-50"
          >
            <Download size={20} />
            Export CSV
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors shadow-sm"
          >
            <Plus size={20} />
            Record Sale
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">Today's Sales</p>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <ShoppingCart size={18} />
            </div>
          </div>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {sales.filter(s => formatDate(s.date) === formatDate(new Date())).length}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">Today's Revenue</p>
            <div className="p-2 bg-green-50 text-green-600 rounded-lg">
              <ArrowUpRight size={18} />
            </div>
          </div>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {formatCurrency(sales
              .filter(s => formatDate(s.date) === formatDate(new Date()))
              .reduce((acc, s) => acc + s.totalPrice, 0)
            )}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">Today's Profit</p>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
              <ArrowUpRight size={18} />
            </div>
          </div>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {formatCurrency(sales
              .filter(s => formatDate(s.date) === formatDate(new Date()))
              .reduce((acc, s) => acc + s.profit, 0)
            )}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Date</th>
                <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Product</th>
                <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Quantity</th>
                <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Total</th>
                <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-gray-400">Loading transactions...</td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-gray-400">No transactions recorded yet.</td>
                </tr>
              ) : (
                sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900">{formatDate(sale.date)}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">{sale.productName}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">{sale.quantity}</td>
                    <td className="px-6 py-4 font-medium text-gray-900">{formatCurrency(sale.totalPrice)}</td>
                    <td className="px-6 py-4">
                      <span className="text-green-600 font-medium">{formatCurrency(sale.profit)}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Sale Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-2xl shadow-xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <h3 className="text-lg font-bold text-gray-900 text-center w-full">Record New Sale</h3>
                <button onClick={() => setIsModalOpen(false)} className="absolute right-6 top-4 text-gray-400 hover:text-gray-600 transition-colors">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleRecordSale} className="p-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700">Select Product</label>
                  <select
                    required
                    value={newSale.productId}
                    onChange={(e) => setNewSale({ ...newSale, productId: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all appearance-none"
                  >
                    <option value="">Choose a product...</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id} disabled={p.stock <= 0}>
                        {p.name} ({p.stock} in stock) - {formatCurrency(p.sellingPrice)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700">Quantity</label>
                  <input
                    required
                    type="number"
                    min="1"
                    max={selectedProduct?.stock || 1}
                    value={newSale.quantity}
                    onChange={(e) => setNewSale({ ...newSale, quantity: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                  />
                </div>

                {selectedProduct && (
                  <div className="p-4 bg-gray-50 rounded-lg space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Unit Price:</span>
                      <span className="font-medium">{formatCurrency(selectedProduct.sellingPrice)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Quantity:</span>
                      <span className="font-medium">x {newSale.quantity}</span>
                    </div>
                    <div className="pt-2 border-t border-gray-200 flex justify-between font-bold text-gray-900">
                      <span>Total:</span>
                      <span>{formatCurrency(selectedProduct.sellingPrice * parseInt(newSale.quantity || '0'))}</span>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !newSale.productId}
                  className="w-full px-4 py-3 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition-all shadow-sm active:scale-95 disabled:opacity-50 disabled:active:scale-100"
                >
                  {submitting ? 'Processing...' : 'Complete Sale'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
