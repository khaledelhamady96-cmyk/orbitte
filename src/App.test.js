import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Table, 
  FileSpreadsheet, 
  Settings, 
  Users, 
  BarChart3, 
  Save, 
  Upload, 
  Search, 
  Bell, 
  Menu, 
  X,
  ChevronRight,
  Database,
  Activity
} from 'lucide-react';

// --- Mock Data & Components simulating the Excel System logic ---

// محاكاة لبيانات أوراق العمل (Sheets) المستخرجة من الملف
const INITIAL_SHEETS = [
  { id: 1, name: 'Dashboard', type: 'dashboard' },
  { id: 2, name: 'البيانات الرئيسية', type: 'grid', data: Array(15).fill(0).map((_, i) => ({ id: i + 1, col1: `عميل ${i + 1}`, col2: Math.floor(Math.random() * 5000) + 1000, col3: 'نشط', col4: '2023-10-01' })) },
  { id: 3, name: 'المبيعات', type: 'grid', data: Array(10).fill(0).map((_, i) => ({ id: i + 1, col1: `فاتورة #${200 + i}`, col2: Math.floor(Math.random() * 10000), col3: 'تم الدفع', col4: 'الرياض' })) },
  { id: 4, name: 'المخزون', type: 'grid', data: Array(20).fill(0).map((_, i) => ({ id: i + 1, col1: `منتج XYZ-${i}`, col2: Math.floor(Math.random() * 100), col3: 'مستودع جدة', col4: 'متوفر' })) },
  { id: 5, name: 'التقارير', type: 'reports' },
];

const KPICard = ({ title, value, icon: Icon, trend, color }) => (
  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
    <div className="flex justify-between items-start">
      <div>
        <p className="text-gray-500 text-sm font-medium mb-1">{title}</p>
        <h3 className="text-2xl font-bold text-gray-800">{value}</h3>
      </div>
      <div className={`p-2 rounded-lg ${color}`}>
        <Icon size={20} className="text-white" />
      </div>
    </div>
    <div className="mt-4 flex items-center text-sm">
      <span className={`font-medium ${trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
        {trend > 0 ? '+' : ''}{trend}%
      </span>
      <span className="text-gray-400 mx-2">مقارنة بالشهر الماضي</span>
    </div>
  </div>
);

const DataGrid = ({ data, title }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
    <div className="p-5 border-b border-gray-100 flex justify-between items-center">
      <h3 className="font-bold text-gray-800 flex items-center gap-2">
        <Database size={18} className="text-blue-600" />
        {title}
      </h3>
      <div className="flex gap-2">
        <button className="px-3 py-1.5 text-sm bg-gray-50 text-gray-600 rounded hover:bg-gray-100 border border-gray-200">تصفية</button>
        <button className="px-3 py-1.5 text-sm bg-blue-50 text-blue-600 rounded hover:bg-blue-100 border border-blue-200">تصدير</button>
      </div>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-right">
        <thead className="bg-gray-50 text-gray-500 text-sm">
          <tr>
            <th className="px-6 py-3 font-medium">المعرف</th>
            <th className="px-6 py-3 font-medium">البيان</th>
            <th className="px-6 py-3 font-medium">القيمة</th>
            <th className="px-6 py-3 font-medium">الحالة</th>
            <th className="px-6 py-3 font-medium">التاريخ/ملاحظات</th>
            <th className="px-6 py-3 font-medium">إجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {data.map((row) => (
            <tr key={row.id} className="hover:bg-gray-50 transition-colors text-sm text-gray-700">
              <td className="px-6 py-3 font-medium text-gray-900">#{row.id}</td>
              <td className="px-6 py-3">{row.col1}</td>
              <td className="px-6 py-3">{row.col2.toLocaleString()} ر.س</td>
              <td className="px-6 py-3">
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                  row.col3 === 'نشط' || row.col3 === 'متوفر' || row.col3 === 'تم الدفع' 
                    ? 'bg-green-100 text-green-700' 
                    : 'bg-yellow-100 text-yellow-700'
                }`}>
                  {row.col3}
                </span>
              </td>
              <td className="px-6 py-3 text-gray-500">{row.col4}</td>
              <td className="px-6 py-3">
                <button className="text-blue-600 hover:text-blue-800 font-medium">تعديل</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const DashboardView = () => (
  <div className="space-y-6">
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      <KPICard title="إجمالي الإيرادات" value="540,250 ر.س" icon={Activity} trend={12.5} color="bg-blue-500" />
      <KPICard title="العملاء الجدد" value="1,250" icon={Users} trend={8.2} color="bg-purple-500" />
      <KPICard title="المخزون" value="345 صنف" icon={Database} trend={-2.4} color="bg-orange-500" />
      <KPICard title="الطلبات المعلقة" value="45" icon={FileSpreadsheet} trend={0.0} color="bg-pink-500" />
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <h3 className="font-bold text-gray-800 mb-4">تحليل الأداء الشهري</h3>
        <div className="h-64 bg-gray-50 rounded-lg flex items-center justify-center text-gray-400 border-2 border-dashed border-gray-200">
          [مساحة الرسم البياني التفاعلي]
        </div>
      </div>
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <h3 className="font-bold text-gray-800 mb-4">أحدث النشاطات</h3>
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-3 pb-3 border-b border-gray-50 last:border-0 last:pb-0">
              <div className="w-2 h-2 rounded-full bg-blue-500"></div>
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-700">تحديث بيانات العميل #{100+i}</p>
                <p className="text-xs text-gray-400">منذ 2 ساعة</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

export default function App() {
  const [activeSheet, setActiveSheet] = useState(1);
  const [isSidebarOpen, setSidebarOpen] = useState(true);
  const [sheets, setSheets] = useState(INITIAL_SHEETS);
  const [loading, setLoading] = useState(false);

  // محاكاة عملية "تحميل" البيانات عند البدء
  useEffect(() => {
    setLoading(true);
    setTimeout(() => setLoading(false), 800);
  }, []);

  const activeSheetData = sheets.find(s => s.id === activeSheet);

  const handleFileUpload = () => {
    alert("سيتم دمج وظيفة قراءة ملفات XLSM هنا باستخدام مكتبة SheetJS لقراءة البيانات الحقيقية من ملف Orbitte.");
  };

  return (
    <div className="flex h-screen bg-gray-50 font-sans text-right" dir="rtl">
      {/* Sidebar */}
      <div 
        className={`${
          isSidebarOpen ? 'w-64' : 'w-20'
        } bg-slate-900 text-white transition-all duration-300 flex flex-col shadow-xl z-20`}
      >
        <div className="p-5 flex items-center justify-between border-b border-slate-800">
          {isSidebarOpen ? (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-bold">O</div>
              <span className="font-bold text-lg tracking-wide">Orbitte Sys</span>
            </div>
          ) : (
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-bold mx-auto">O</div>
          )}
          <button onClick={() => setSidebarOpen(!isSidebarOpen)} className="text-slate-400 hover:text-white hidden md:block">
            {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 space-y-1">
          {sheets.map((sheet) => (
            <button
              key={sheet.id}
              onClick={() => setActiveSheet(sheet.id)}
              className={`w-full flex items-center gap-3 px-5 py-3 transition-colors relative ${
                activeSheet === sheet.id 
                  ? 'bg-blue-600 text-white' 
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {sheet.type === 'dashboard' && <LayoutDashboard size={20} />}
              {sheet.type === 'grid' && <Table size={20} />}
              {sheet.type === 'reports' && <BarChart3 size={20} />}
              
              {isSidebarOpen && <span className="font-medium">{sheet.name}</span>}
              {activeSheet === sheet.id && <div className="absolute left-0 top-0 bottom-0 w-1 bg-white"></div>}
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-slate-800">
          <button 
            onClick={handleFileUpload}
            className={`flex items-center gap-3 w-full px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors ${!isSidebarOpen && 'justify-center'}`}
          >
            <Upload size={20} />
            {isSidebarOpen && <span>استيراد XLSM</span>}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden h-full">
        {/* Top Header */}
        <header className="bg-white shadow-sm border-b border-gray-200 py-3 px-6 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <button className="md:hidden text-gray-500" onClick={() => setSidebarOpen(!isSidebarOpen)}>
              <Menu size={24} />
            </button>
            <h2 className="text-xl font-bold text-gray-800">{activeSheetData?.name}</h2>
            <span className="px-2 py-1 bg-blue-50 text-blue-600 text-xs rounded border border-blue-100">
              آخر تحديث: اليوم 10:30 ص
            </span>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="relative hidden md:block">
              <Search size={18} className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input 
                type="text" 
                placeholder="بحث في النظام..." 
                className="pr-10 pl-4 py-2 bg-gray-100 border-transparent focus:bg-white focus:border-blue-300 rounded-lg text-sm w-64 transition-all outline-none border"
              />
            </div>
            <button className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-colors relative">
              <Bell size={20} />
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
            </button>
            <div className="w-8 h-8 bg-gradient-to-tr from-blue-500 to-purple-500 rounded-full border-2 border-white shadow-md cursor-pointer"></div>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-6 relative">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
          ) : (
            <div className="max-w-7xl mx-auto">
              {activeSheetData?.type === 'dashboard' && <DashboardView />}
              
              {activeSheetData?.type === 'grid' && (
                <DataGrid data={activeSheetData.data} title={`بيانات ${activeSheetData.name}`} />
              )}

              {activeSheetData?.type === 'reports' && (
                <div className="flex flex-col items-center justify-center h-96 bg-white rounded-xl border border-dashed border-gray-300 text-gray-400">
                  <BarChart3 size={48} className="mb-4 opacity-50" />
                  <h3 className="text-lg font-medium text-gray-600">مركز التقارير</h3>
                  <p className="text-sm">اختر نوع التقرير لتوليد البيانات من ملف Orbitte</p>
                  <button className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                    إنشاء تقرير جديد
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}