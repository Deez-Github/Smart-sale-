import { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  orderBy,
  limit
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { ai, MODELS } from '../lib/ai';
import { Product, Sale } from '../types';
import { Sparkles, TrendingUp, TrendingDown, Target, Zap, Loader2, BrainCircuit } from 'lucide-react';
import { formatCurrency, formatDate, cn } from '../lib/utils';
import { motion } from 'motion/react';
import { Type } from '@google/genai';

interface BusinessInsight {
  title: string;
  description: string;
  type: 'positive' | 'negative' | 'neutral';
  action?: string;
}

export function Insights() {
  const { user, profile } = useAuth();
  const [insights, setInsights] = useState<BusinessInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const generateInsights = async (products: Product[], sales: Sale[]) => {
    if (generating) return;
    setGenerating(true);

    try {
      const summary = {
        businessName: profile?.businessName,
        totalProducts: products.length,
        totalSales: sales.length,
        totalRevenue: sales.reduce((acc, s) => acc + s.totalPrice, 0),
        totalProfit: sales.reduce((acc, s) => acc + s.profit, 0),
        lowStockItems: products.filter(p => p.stock <= (p.stockThreshold || 5)).map(p => p.name),
        topProducts: [...new Set(sales.map(s => s.productName))].map(name => ({
          name,
          count: sales.filter(s => s.productName === name).reduce((acc, s) => acc + s.quantity, 0)
        })).sort((a,b) => b.count - a.count).slice(0, 3)
      };

      const prompt = `As a smart business advisor for "${summary.businessName}", analyze the following data and provide 4-5 strategic insights.
      Data Summary:
      - Total Products: ${summary.totalProducts}
      - Total Sales Count: ${summary.totalSales}
      - Total Revenue: $${summary.totalRevenue}
      - Total Profit: $${summary.totalProfit}
      - Low Stock Products: ${summary.lowStockItems.join(', ') || 'None'}
      - Best Selling Products: ${summary.topProducts.map(tp => `${tp.name} (${tp.count} sold)`).join(', ')}

      Return the insights as a JSON array of objects with keys: title, description, type ('positive', 'negative', 'neutral'), and action (a short recommendation).`;

      const result = await ai.models.generateContent({
        model: MODELS.flash,
        contents: [{ parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                type: { type: Type.STRING, enum: ['positive', 'negative', 'neutral'] },
                action: { type: Type.STRING }
              },
              required: ['title', 'description', 'type']
            }
          }
        }
      });

      const parsedInsights = JSON.parse(result.text || '[]');
      setInsights(parsedInsights);
    } catch (error) {
      console.error('Error generating insights:', error);
    } finally {
      setGenerating(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;
      setLoading(true);

      try {
        const [prodsSnap, salesSnap] = await Promise.all([
          getDocs(query(collection(db, 'products'), where('userId', '==', user.uid))),
          getDocs(query(collection(db, 'sales'), where('userId', '==', user.uid), orderBy('date', 'desc'), limit(100)))
        ]);

        const products = prodsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Product));
        const sales = salesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Sale));

        await generateInsights(products, sales);
      } catch (error) {
        console.error('Error fetching data for insights:', error);
        setLoading(false);
      }
    };

    fetchData();
  }, [user]);

  const getIcon = (type: string) => {
    switch (type) {
      case 'positive': return <TrendingUp className="text-green-600" />;
      case 'negative': return <TrendingDown className="text-red-600" />;
      default: return <Target className="text-blue-600" />;
    }
  };

  const getBg = (type: string) => {
    switch (type) {
      case 'positive': return 'bg-green-50 border-green-100';
      case 'negative': return 'bg-red-50 border-red-100';
      default: return 'bg-blue-50 border-blue-100';
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Sparkles className="text-purple-600" />
            AI Business Insights
          </h1>
          <p className="text-gray-500">Smart pointers to help you grow your business</p>
        </div>
        <button
          onClick={() => {
            setLoading(true);
            window.location.reload();
          }}
          disabled={generating}
          className="flex items-center justify-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-purple-700 transition-colors shadow-sm disabled:opacity-50"
        >
          {generating ? <Loader2 size={20} className="animate-spin" /> : <BrainCircuit size={20} />}
          Refresh Insights
        </button>
      </header>

      {loading ? (
        <div className="flex flex-col h-96 items-center justify-center space-y-4">
          <div className="h-12 w-12 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-gray-500 font-medium animate-pulse text-center">
            {generating ? 'Gemini is analyzing your business data...' : 'Gathering latest data...'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {insights.map((insight, i) => (
            <motion.div
              key={insight.title}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
              className={cn("p-6 rounded-2xl border flex flex-col h-full", getBg(insight.type))}
            >
              <div className="flex items-start gap-4 mb-4">
                <div className="p-2 bg-white rounded-xl shadow-sm">
                  {getIcon(insight.type)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{insight.title}</h3>
                  <p className="text-sm text-gray-600 mt-1 leading-relaxed">{insight.description}</p>
                </div>
              </div>
              
              {insight.action && (
                <div className="mt-auto pt-4 border-t border-black/5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                    <Zap size={14} className="text-amber-500 fill-amber-500" />
                    Recommended Action
                  </div>
                  <p className="text-sm font-medium text-gray-900 bg-white/50 p-3 rounded-lg border border-white/50">
                    {insight.action}
                  </p>
                </div>
              )}
            </motion.div>
          ))}
          {insights.length === 0 && !generating && (
            <div className="col-span-full py-20 text-center bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
              <p className="text-gray-400">Not enough data yet for deep insights. Try recording more sales!</p>
            </div>
          )}
        </div>
      )}
      
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
          <Target size={20} className="text-blue-600" />
          Data Coverage
        </h3>
        <p className="text-sm text-gray-600">
          Insights are generated by analyzing your last 100 sales and current inventory levels. 
          The more data you record, the more accurate the trends identification becomes.
        </p>
      </div>
    </div>
  );
}
