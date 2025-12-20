import React, { useState, useEffect, useCallback } from 'react';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, onSnapshot, runTransaction, query, orderBy, addDoc, updateDoc, deleteDoc, getDocs, where } from 'firebase/firestore';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged, signOut } from 'firebase/auth';
import { getAnalytics } from "firebase/analytics";

// *******************************************************************
// 1. إعدادات الهوية وحقوق الملكية
// *******************************************************************

const COMPANY_DATA = {
    //⚠️ لاحظ أننا نكتب اسم الصورة فقط مسبوقاً بـ /
    logoUrl: "/logo.png",
    
    developerName: "Khaled Elhamady",
    developerPhone: "01099099127",
    appName: "Orbitte ERP"
};
// *******************************************************************
// 2. إعدادات Firebase والتهيئة
// *******************************************************************

const firebaseConfig = {
    apiKey: "AIzaSyC-DY1ZT4gSS3SPBit4fpMmgDL8cuvpY1Q",
    authDomain: "orbitte-9adda.firebaseapp.com",
    databaseURL: "https://orbitte-9adda-default-rtdb.firebaseio.com",
    projectId: "orbitte-9adda",
    storageBucket: "orbitte-9adda.firebasestorage.app",
    messagingSenderId: "597162329128",
    appId: "1:597162329128:web:85a76ebb958675f2bbe11d",
    measurementId: "G-M59L8HCP89"
};

// تهيئة المتغيرات العامة
let app;
let db;
let auth;
let analytics;

try {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
    analytics = getAnalytics(app);
} catch (error) {
    console.error("Firebase Initialization Error:", error);
}

// دالة مساعدة لضمان تحويل القيم الرقمية
const parseNumber = (value) => parseFloat(value || 0);

// إعدادات البيئة
const globalWindow = typeof window !== 'undefined' ? window : {};
const initialAuthToken = globalWindow.__initial_auth_token !== undefined ? globalWindow.__initial_auth_token : null;
const appId = globalWindow.__app_id !== undefined ? globalWindow.__app_id : firebaseConfig.projectId;

// ------------------------------------------------------------
// 3. المكون الرئيسي
// ------------------------------------------------------------
const App = () => {
    
    // === حالة التحقق والأمان ===
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [isAuthReady, setIsAuthReady] = useState(!db); 
    const [userId, setUserId] = useState(null);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false); 
    
    // 🌟 ميزة التنقل والرجوع
    const [activeSection, setActiveSection] = useState('dashboard');
    const [historyStack, setHistoryStack] = useState(['dashboard']); 

    const navigateTo = useCallback((sectionKey) => {
        setActiveSection(sectionKey);
        setHistoryStack(prev => {
            // منع تكرار إضافة نفس القسم إذا كان هو الأخير
            if (prev[prev.length - 1] !== sectionKey) { 
                return [...prev, sectionKey];
            }
            return prev;
        });
        setIsSidebarOpen(false); // إغلاق الشريط الجانبي بعد التنقل
    }, []);

    const goBack = useCallback(() => {
        setHistoryStack(prev => {
            if (prev.length > 1) {
                const newStack = prev.slice(0, -1);
                setActiveSection(newStack[newStack.length - 1]);
                return newStack;
            }
            // إذا كان لا يوجد سجل، نبقى على لوحة التحكم
            setActiveSection('dashboard');
            return ['dashboard'];
        });
    }, []);
    // ------------------------------------------------------------

    // === متغيرات إدارة المستخدمين ===
    const [loginUsername, setLoginUsername] = useState('');
    const [loginPassword, setLoginPassword] = useState('');
    const [currentUserRole, setCurrentUserRole] = useState(null);
    const [currentUserName, setCurrentUserName] = useState('');
    const [usersList, setUsersList] = useState([]);
    
    // متغيرات التعديل (Existing User Edit)
    const [editingUser, setEditingUser] = useState(null);
    const [newUserPassword, setNewUserPassword] = useState('');
    const [newDisplayName, setNewDisplayName] = useState('');
    const [newUsernameInput, setNewUsernameInput] = useState('');

    // === متغيرات إضافة مستخدم جديد (New User Create) ===
    const [createUsername, setCreateUsername] = useState('');
    const [createPassword, setCreatePassword] = useState('');
    const [createDisplayName, setCreateDisplayName] = useState('');
    const [createRole, setCreateRole] = useState('user'); 

    // === دوال مساعدة لـ Firestore ===
    const getCollectionPath = (collectionName) => {
        return `artifacts/${appId}/${collectionName}`;
    };

    // === State Variables (المتغيرات) ===
    const [loading, setLoading] = useState(false);
    const [printInvoice, setPrintInvoice] = useState(null);
    const [printReport, setPrintReport] = useState(null);
    const [accountStatement, setAccountStatement] = useState(null);
    
    // Data Lists
    const [products, setProducts] = useState([]);
    const [bomList, setBomList] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [purchases, setPurchases] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [assets, setAssets] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [suppliers, setSuppliers] = useState([]);
    
    const [searchTerm, setSearchTerm] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    
    // Inputs
    const [salesCart, setSalesCart] = useState([]);
    const [purchaseCart, setPurchaseCart] = useState([]);
    const [itemInput, setItemInput] = useState({ id: '', qty: 1 });
    const [purchaseItemCost, setPurchaseItemCost] = useState(0);
    
    // Auth & Confirmation Modal State
    const [confirmAction, setConfirmAction] = useState(null); 
    const [alertMessage, setAlertMessage] = useState(null); 

    const defaultDate = new Date().toISOString().split('T')[0];

    // Input States
    const [salesInput, setSalesInput] = useState({ invNum: '', customerId: '', date: defaultDate, paid: 0, paymentMethod: 'cash', dueDate: '', isMaintenance: false, deviceInfo: '', laborCost: 0 });
    const [purchaseInput, setPurchaseInput] = useState({ invNum: '', supplierId: '', date: defaultDate, paid: 0, paymentMethod: 'cash', dueDate: '' });
    const [prodInput, setProdInput] = useState({ productId: '', qty: 1 });
    const [expenseInput, setExpenseInput] = useState({ title: '', amount: 0, date: defaultDate });
    const [empInput, setEmpInput] = useState({ name: '', salary: 0, job: '' });
    const [newProdInput, setNewProdInput] = useState({ name: '', price: 0, stock: 0 });
    
    // BOM Editing States
    const [newBomInput, setNewBomInput] = useState({ finishedId: '', componentId: '', qty: 1 });
    const [editingBomId, setEditingBomId] = useState(null);
    const [editingBomQty, setEditingBomQty] = useState(0);

    const [assetInput, setAssetInput] = useState({ name: '', type: '', status: 'good', purchaseDate: '' });
    const [maintenanceInput, setMaintenanceInput] = useState({ assetId: '', cost: 0, description: '', type: 'parts' });
    const [contactInput, setContactInput] = useState({ name: '', phone: '', address: '', type: 'customer' });
    const [fastContactData, setFastContactData] = useState({ name: '', phone: '', type: '' });
    const [isAddingContact, setIsAddingContact] = useState(false);
    
    // Editing States
    const [editingEmpId, setEditingEmpId] = useState(null);
    const [editingSalary, setEditingSalary] = useState(0);
    const [editingEmpName, setEditingEmpName] = useState('');
    const [editingEmpJob, setEditingEmpJob] = useState('');    
    const [editingTransId, setEditingTransId] = useState(null);
    const [editingTransAmount, setEditingTransAmount] = useState(0);
    const [editingTransReason, setEditingTransReason] = useState('');
    const [editingProdId, setEditingProdId] = useState(null);
    const [editingProdName, setNewProdName] = useState('');
    const [editingProdPrice, setEditingProdPrice] = useState(0);
    const [editingProdStock, setEditingProdStock] = useState(0);
    const [editingContactId, setEditingContactId] = useState(null);
    const [editingContactData, setEditingContactData] = useState({});

    // New States for Debt Management
    const [supplierPayment, setSupplierPayment] = useState({ supplierId: '', amount: 0 });
    const [customerCollection, setCustomerCollection] = useState({ customerId: '', amount: 0 });

    const customAlert = (message, type = 'error') => {
        setAlertMessage({ message, type });
        setTimeout(() => setAlertMessage(null), 5000);
    };

    // 🌟 دالة الخروج من الحساب
    const handleLogout = async () => {
        setLoading(true);
        try {
            await signOut(auth);
            setIsLoggedIn(false);
            setUserId(null);
            setCurrentUserRole(null);
            setCurrentUserName('');
            setActiveSection('dashboard');
            setHistoryStack(['dashboard']); // إعادة تعيين مكدس التنقل
            customAlert("تم الخروج بنجاح.", 'success');
        } catch (error) {
            console.error("Logout Error:", error);
            customAlert("فشل في عملية الخروج.", 'error');
        } finally {
            setLoading(false);
        }
    };
    
    // ------------------------------------------------------------
    // 4. التهيئة والتحميل و Hooks
    // ------------------------------------------------------------
    useEffect(() => {
        if (!auth) return;
        const handleAuth = async () => {
            if (initialAuthToken) {
                try { await signInWithCustomToken(auth, initialAuthToken); } catch (error) { await signInAnonymously(auth); }
            } else { await signInAnonymously(auth); }
        };
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            if (user) { setUserId(user.uid); } else { setUserId(null); }
            setIsAuthReady(true);
        });
        handleAuth();
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        if (!db) return;
        const initSystemUsers = async () => {
            const usersRef = collection(db, `artifacts/${appId}/system_users`);
            try {
                const snapshot = await getDocs(usersRef);
                if (snapshot.empty) {
                    console.log("Creating default users...");
                    await runTransaction(db, async (t) => {
                        t.set(doc(db, `artifacts/${appId}/system_users`, "admin_user"), { username: "admin", password: "123", role: "admin", displayName: "المدير العام" });
                        t.set(doc(db, `artifacts/${appId}/system_users`, "normal_user"), { username: "user", password: "123", role: "user", displayName: "مستخدم" });
                    });
                }
                onSnapshot(usersRef, (snap) => setUsersList(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
            } catch (error) { console.error("Error initializing users:", error); }
        };
        initSystemUsers();
    }, [db]);

    useEffect(() => {
        if (!isLoggedIn || !db || !isAuthReady) return;
        const handleSnapshotError = (error, collectionName) => { console.error(`Error loading ${collectionName}: `, error); };

        const unsubProd = onSnapshot(collection(db, getCollectionPath("products")), (snap) => setProducts(snap.docs.map(d => ({ id: d.id, ...d.data(), price: parseNumber(d.data().price), stock: parseNumber(d.data().stock) }))), (error) => handleSnapshotError(error, "products"));
        const unsubBom = onSnapshot(collection(db, getCollectionPath("bom")), (snap) => setBomList(snap.docs.map(d => ({ id: d.id, ...d.data(), qtyNeeded: parseNumber(d.data().qtyNeeded) }))), (error) => handleSnapshotError(error, "bom"));
        const unsubInv = onSnapshot(query(collection(db, getCollectionPath("invoices")), orderBy("date", "desc")), (snap) => {
            setInvoices(snap.docs.map(d => ({ id: d.id, ...d.data(), total: parseNumber(d.data().total), paid: parseNumber(d.data().paid), remaining: parseNumber(d.data().remaining), laborCost: parseNumber(d.data().laborCost) })));
            setSalesInput(prev => ({...prev, invNum: 1000 + snap.size + 1}));
        }, (error) => handleSnapshotError(error, "invoices"));
        const unsubPur = onSnapshot(query(collection(db, getCollectionPath("purchases")), orderBy("date", "desc")), (snap) => {
    const fetchedPurchases = snap.docs.map(d => {
        const data = d.data();
        return {
            id: d.id,
            ...data,
            total: parseNumber(data.total),
            paid: parseNumber(data.paid),
            remaining: parseNumber(data.remaining),
            // الحماية هنا: التأكد من أن الأصناف داخل الفاتورة لا تسبب انهياراً إذا حُذف الصنف الأصلي
            items: (data.items || []).map(item => ({
                ...item,
                stock: item?.stock !== undefined ? parseNumber(item.stock) : 0,
                price: parseNumber(item.price || item.cost)
            }))
        };
    });
    setPurchases(fetchedPurchases);
    setPurchaseInput(prev => ({...prev, invNum: 2000 + snap.size + 1}));
}, (error) => handleSnapshotError(error, "purchases"));

        const unsubTrans = onSnapshot(query(collection(db, getCollectionPath("transactions")), orderBy("date", "desc")), (snap) => setTransactions(snap.docs.map(d => ({ id: d.id, ...d.data(), amount: parseNumber(d.data().amount) }))), (error) => handleSnapshotError(error, "transactions"));
        const unsubEmp = onSnapshot(query(collection(db, getCollectionPath("employees")), orderBy("name", "asc")), (snap) => setEmployees(snap.docs.map(d => ({ id: d.id, ...d.data(), salary: parseNumber(d.data().salary) }))), (error) => handleSnapshotError(error, "employees"));
        const unsubAssets = onSnapshot(collection(db, getCollectionPath("assets")), (snap) => setAssets(snap.docs.map(d => ({id: d.id, ...d.data()}))), (error) => handleSnapshotError(error, "assets"));
        const unsubContacts = onSnapshot(collection(db, getCollectionPath("contacts")), (snap) => {
            const allContacts = snap.docs.map(d => ({id: d.id, ...d.data()}));
            setCustomers(allContacts.filter(c => c.type === 'customer'));
            setSuppliers(allContacts.filter(c => c.type === 'supplier'));
        }, (error) => handleSnapshotError(error, "contacts"));
        
        return () => { if (db) { unsubProd(); unsubBom(); unsubInv(); unsubPur(); unsubTrans(); unsubEmp(); unsubAssets(); unsubContacts(); } };
    }, [isLoggedIn, isAuthReady, userId]);

    useEffect(() => {
        if (currentUserRole === 'user' && usersList.length > 0 && !editingUser) {
            const selfUser = usersList.find(u => u.displayName === currentUserName);
            if (selfUser) {
                setEditingUser(selfUser);
                setNewDisplayName(selfUser.displayName);
                setNewUsernameInput(selfUser.username);
            }
        }
    }, [currentUserRole, usersList, currentUserName]); 
    
// ... (يُرجى الانتقال إلى الجزء التالي) ...
// ... (تابع الجزء الأول) ...

    // ------------------------------------------------------------
    // 5. الدوال المنطقية والمحاسبية
    // ------------------------------------------------------------

    const getTreasuryBalance = useCallback(() => transactions.reduce((acc, curr) => curr.type === 'in' ? acc + curr.amount : acc - curr.amount, 0), [transactions]);

    const calculateIncomeStatement = useCallback(() => {
        const totalSales = invoices.reduce((acc, inv) => acc + inv.total, 0);
        const totalPurchases = purchases.reduce((acc, pur) => acc + pur.total, 0);
        const totalExpenses = transactions.filter(t => t.category === 'expense' || t.category === 'salary' || t.category === 'maintenance').reduce((acc, t) => acc + t.amount, 0);
        const grossProfit = totalSales - totalPurchases;
        const netProfit = grossProfit - totalExpenses;
        return { totalSales, totalPurchases, totalExpenses, grossProfit, netProfit };
    }, [invoices, purchases, transactions]);

    const calculateBalanceSheet = useCallback(() => {
        const cash = getTreasuryBalance();
        const inventoryValue = products.reduce((acc, p) => acc + (p.stock * p.price), 0);
        const receivables = invoices.reduce((acc, inv) => acc + inv.remaining, 0);
        const assetsValue = assets.length * 10000; 
        const totalAssets = cash + inventoryValue + receivables + assetsValue;
        const payables = purchases.reduce((acc, pur) => acc + pur.remaining, 0);
        const totalLiabilities = payables;
        const equity = totalAssets - totalLiabilities;
        return { cash, inventoryValue, receivables, assetsValue, totalAssets, payables, totalLiabilities, equity };
    }, [getTreasuryBalance, products, invoices, purchases, assets.length]);

    // تنفيذ الحسابات
    const incomeStatement = calculateIncomeStatement();
    const balanceSheet = calculateBalanceSheet();
    
    // ------------------------------------------------------------
    // 6. دوال عربة التسوق والبحث
    // ------------------------------------------------------------

    const removeFromSalesCart = (index) => setSalesCart(salesCart.filter((_, i) => i !== index));
    const removeFromPurchaseCart = (index) => setPurchaseCart(purchaseCart.filter((_, i) => i !== index));

    const addToSalesCart = () => {
        const { id, qty } = itemInput;
        const p = products.find(x => x.id === id);
        const parsedQty = parseFloat(qty);
        
        if(!p || parsedQty <= 0) return customAlert("يرجى اختيار صنف وكمية صحيحة.", 'warning');
        if(p.stock < parsedQty) customAlert(`تنبيه: رصيد ${p.name} لا يكفي! المطلوب ${parsedQty}، المتوفر ${p.stock}`, 'warning');

        const existingItemIndex = salesCart.findIndex(i => i.id === id);
        if (existingItemIndex > -1) {
            const newCart = [...salesCart];
            const updatedQty = newCart[existingItemIndex].qty + parsedQty;
            newCart[existingItemIndex].qty = updatedQty;
            newCart[existingItemIndex].total = updatedQty * p.price;
            setSalesCart(newCart);
        } else {
            setSalesCart([...salesCart, { ...p, qty: parsedQty, total: parsedQty * p.price }]);
        }
    };

    const addToPurchaseCart = () => {
        const { id, qty } = itemInput;
        const cost = parseFloat(purchaseItemCost);
        const parsedQty = parseFloat(qty);
        const p = products.find(x => x.id === id);
        if(!p || parsedQty <= 0 || cost <= 0) return customAlert("يرجى اختيار صنف وإدخال كمية وتكلفة صحيحة.", 'error');
        const existingItemIndex = purchaseCart.findIndex(i => i.id === id);
        if (existingItemIndex > -1) {
            const newCart = [...purchaseCart];
            const newQty = newCart[existingItemIndex].qty + parsedQty;
            const newTotalCost = newCart[existingItemIndex].total + (parsedQty * cost);
            newCart[existingItemIndex].qty = newQty;
            newCart[existingItemIndex].cost = newTotalCost / newQty;
            newCart[existingItemIndex].total = newTotalCost;
            setPurchaseCart(newCart);
        } else {
            setPurchaseCart([...purchaseCart, { ...p, qty: parsedQty, cost: cost, total: parsedQty * cost }]);
        }
        setItemInput({ id: '', qty: 1 });
        setPurchaseItemCost(0);
    };

    const handleGlobalSearch = useCallback(() => {
        const term = searchTerm.toLowerCase().trim();
        if (term === '') { setSearchResults([]); return; }
        const results = [];
        [...customers, ...suppliers].forEach(c => {
            const name = c.name || '';
            const phone = c.phone || '';
            if (name.toLowerCase().includes(term) || phone.includes(term)) {
                results.push({ type: c.type === 'customer' ? 'عميل' : 'مورد', name: name, link: 'contacts', data: c });
            }
        });
        invoices.forEach(inv => {
            const invNum = (inv.invNum || '').toString();
            const customerName = inv.customer || '';
            if (invNum.includes(term) || customerName.toLowerCase().includes(term)) {
                results.push({ type: inv.type === 'service' ? 'فاتورة صيانة' : 'فاتورة بيع', name: `رقم ${invNum} (${customerName})`, link: 'sales_log', data: inv });
            }
        });
        purchases.forEach(pur => {
            const invNum = (pur.invNum || '').toString();
            const supplierName = pur.supplier || '';
            if (invNum.includes(term) || supplierName.toLowerCase().includes(term)) {
                results.push({ type: pur.type === 'maintenance' ? 'صيانة خارجية' : 'فاتورة شراء', name: `رقم ${invNum} (${supplierName})`, link: 'purchase_log', data: pur });
            }
        });
        setSearchResults(results);
    }, [searchTerm, customers, suppliers, invoices, purchases]);

// ... (يُرجى الانتقال إلى الجزء التالي) ...
// ... (تابع الجزء الثاني) ...

    // ------------------------------------------------------------
    // 7. دوال حفظ وحذف البيانات (CRUD Logic)
    // ------------------------------------------------------------

    const deleteContactLogic = async (contactId, name) => {
        setLoading(true);
        try {
            if (!db || !userId) throw new Error("Firebase not ready.");
            await deleteDoc(doc(db, getCollectionPath("contacts"), contactId));
            customAlert(`تم حذف ${name}.`, 'success');
        } catch (e) { customAlert("خطأ في الحذف: " + e.message, 'error'); } finally { setLoading(false); }
    };

    const handleConfirm = (message, onConfirm) => { setConfirmAction({ message, onConfirm }); };
    const confirmWrapper = (message, onConfirm) => { handleConfirm(message, () => { onConfirm(); setConfirmAction(null); }); };

    const deleteContact = (c) => confirmWrapper(`هل أنت متأكد من حذف ${c.name}؟`, () => deleteContactLogic(c.id, c.name));
    const deleteEmployee = (e) => confirmWrapper(`هل أنت متأكد من حذف الموظف ${e.name}؟`, () => { if (!db || !userId) return customAlert("Firebase not ready.", 'error'); deleteDoc(doc(db, getCollectionPath("employees"), e.id)); });
    const deleteProduct = (p) => confirmWrapper(`هل أنت متأكد من حذف الصنف ${p.name}؟`, () => { if (!db || !userId) return customAlert("Firebase not ready.", 'error'); deleteDoc(doc(db, getCollectionPath("products"), p.id)); });
    const deleteTransaction = (id) => confirmWrapper("هل أنت متأكد من حذف هذه الحركة المالية؟", () => { if (!db || !userId) return customAlert("Firebase not ready.", 'error'); deleteDoc(doc(db, getCollectionPath("transactions"), id)); });
    
    const saveSalesInvoice = async () => {
        if (salesCart.length === 0 && !salesInput.isMaintenance) return customAlert("أضف أصناف للفاتورة", 'error');
        if (!salesInput.customerId) return customAlert("يرجى اختيار العميل.", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error'); 
        const selectedCustomer = customers.find(c => c.id === salesInput.customerId);
        if (!selectedCustomer) return customAlert("العميل غير موجود.", 'error');
        const partsTotal = salesCart.reduce((sum, i) => sum + i.total, 0);
        const laborTotal = salesInput.isMaintenance ? parseFloat(salesInput.laborCost || 0) : 0;
        const totalInvoice = partsTotal + laborTotal;
        const paidAmount = parseFloat(salesInput.paid || 0);
        if (paidAmount > totalInvoice) return customAlert("المبلغ المدفوع أكبر من إجمالي الفاتورة.", 'error');
        setLoading(true);
        try {
            const invoiceRef = doc(collection(db, getCollectionPath("invoices")));
            await runTransaction(db, async (t) => {
                const updates = [];
                for (const item of salesCart) {
                    const ref = doc(db, getCollectionPath("products"), item.id);
                    const snap = await t.get(ref);
                    if(snap.exists() && parseNumber(snap.data().stock) < item.qty) throw new Error(`رصيد ${item.name} غير كاف.`);
                    updates.push({ref, newStock: parseNumber(snap.data().stock) - item.qty});
                }
                updates.forEach(u => t.update(u.ref, {stock: u.newStock}));
                t.set(invoiceRef, { ...salesInput, customer: selectedCustomer.name, customerPhone: selectedCustomer.phone, total: totalInvoice, items: salesCart, paid: paidAmount, remaining: totalInvoice - paidAmount, type: salesInput.isMaintenance ? 'service' : 'sale', invNum: salesInput.invNum });
                // تسجيل الدفعة النقدية فقط
                if(paidAmount > 0 && salesInput.paymentMethod === 'cash') { t.set(doc(collection(db, getCollectionPath("transactions"))), { type: 'in', amount: paidAmount, reason: salesInput.isMaintenance ? `صيانة ${salesInput.invNum}` : `بيع ${salesInput.invNum}`, date: salesInput.date, category: 'sales' }); }
            });
            customAlert("تم الحفظ بنجاح.", 'success'); setSalesCart([]); setSalesInput(prev => ({...prev, customerId: '', paid: 0, paymentMethod: 'cash', dueDate: '', isMaintenance: false, deviceInfo: '', laborCost: 0, invNum: parseInt(prev.invNum) + 1}));
        } catch(e) { console.error(e); customAlert(`خطأ في العملية: ${e.message}`, 'error'); } finally { setLoading(false); }
    };

    const savePurchaseInvoice = async () => {
        if (purchaseCart.length === 0 || !purchaseInput.supplierId) return customAlert("يرجى اختيار المورد.", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        const selectedSupplier = suppliers.find(s => s.id === purchaseInput.supplierId);
        if (!selectedSupplier) return customAlert("المورد غير موجود.", 'error');
        const total = purchaseCart.reduce((sum, i) => sum + i.total, 0);
        const paidAmount = parseFloat(purchaseInput.paid || 0);
        if (paidAmount > total) return customAlert("المبلغ المدفوع أكبر من إجمالي الفاتورة.", 'error');
        setLoading(true);
        try {
            await runTransaction(db, async (t) => {
                const purchaseRef = doc(collection(db, getCollectionPath("purchases")));
                for (const item of purchaseCart) {
                    const ref = doc(db, getCollectionPath("products"), item.id);
                    const snap = await t.get(ref);
                    t.update(ref, { stock: (snap.exists() ? parseNumber(snap.data().stock) : 0) + item.qty });
                }
                t.set(purchaseRef, { ...purchaseInput, supplier: selectedSupplier.name, supplierPhone: selectedSupplier.phone, total: total, items: purchaseCart, paid: paidAmount, remaining: total - paidAmount, type: 'purchase', invNum: purchaseInput.invNum });
                // تسجيل الدفعة النقدية فقط
                if(paidAmount > 0 && purchaseInput.paymentMethod === 'cash') { t.set(doc(collection(db, getCollectionPath("transactions"))), { type: 'out', amount: paidAmount, reason: `شراء ${purchaseInput.invNum}`, date: purchaseInput.date, category: 'purchases' }); }
            });
            customAlert("تم الحفظ بنجاح.", 'success'); setPurchaseCart([]); setPurchaseInput(prev => ({...prev, supplierId: '', paid: 0, invNum: parseInt(prev.invNum) + 1}));
        } catch(e) { console.error(e); customAlert(`خطأ في العملية: ${e.message}`, 'error'); } finally { setLoading(false); }
    };

    const executeProduction = async () => {
        if(!prodInput.productId || prodInput.qty <= 0) return customAlert("اختر منتج نهائي وكمية.", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        const finishedProduct = products.find(p => p.id === prodInput.productId);
        const quantityToProduce = parseFloat(prodInput.qty);
        if (!finishedProduct) return customAlert("المنتج النهائي غير موجود.", 'error');
        const recipe = bomList.filter(b => b.finishedId === finishedProduct.id);
        if(recipe.length === 0) return customAlert(`لا توجد وصفة تصنيع.`, 'error');
        setLoading(true);
        try {
            await runTransaction(db, async (t) => {
                const finRef = doc(db, getCollectionPath("products"), prodInput.productId);
                const finSnap = await t.get(finRef);
                const rawMaterialsData = [];
                for (const item of recipe) {
                    const rawRef = doc(db, getCollectionPath("products"), item.componentId);
                    const rawSnap = await t.get(rawRef);
                    if (!rawSnap.exists()) throw new Error(`مكون ناقص: ${item.componentName}`);
                    rawMaterialsData.push({ ref: rawRef, snap: rawSnap, neededQty: item.qtyNeeded * quantityToProduce, name: item.componentName });
                }
                const updatesToPerform = [];
                for (const raw of rawMaterialsData) {
                    const currentStock = parseNumber(raw.snap.data().stock);
                    if (currentStock < raw.neededQty) throw new Error(`رصيد ${raw.name} غير كاف.`);
                    updatesToPerform.push({ ref: raw.ref, newStock: currentStock - raw.neededQty });
                }
                updatesToPerform.push({ ref: finRef, newStock: parseNumber(finSnap.data().stock) + quantityToProduce });
                updatesToPerform.forEach(u => t.update(u.ref, { stock: u.newStock }));
            });
            customAlert(`تم التصنيع بنجاح.`, 'success'); setProdInput({productId: '', qty: 1});
        } catch(e) { console.error(e); customAlert(`خطأ: ${e.message}`, 'error'); } finally { setLoading(false); }
    };

    const generateAccountStatement = useCallback((contactId, contactName, contactType) => {
        let relevantTransactions = [];
        const isCustomer = contactType === 'customer';
        let relatedDocs = isCustomer ? invoices.filter(i => i.customerId === contactId) : purchases.filter(p => p.supplierId === contactId);
        relatedDocs.forEach(doc => {
            const docType = isCustomer ? 'invoice' : 'purchase_invoice';
            relevantTransactions.push({ date: doc.date, description: (isCustomer ? 'فاتورة بيع رقم ' : 'فاتورة شراء رقم ') + doc.invNum, credit: isCustomer ? doc.total : 0, debit: isCustomer ? 0 : doc.total, type: docType, amount: doc.total, docId: doc.id });
            if (doc.paid > 0) { relevantTransactions.push({ date: doc.date, description: 'دفعة نقدية', credit: isCustomer ? 0 : doc.paid, debit: isCustomer ? doc.paid : 0, type: 'payment', amount: doc.paid, docId: doc.id }); }
        });
        relevantTransactions.sort((a, b) => new Date(a.date) - new Date(b.date));
        let currentBalance = 0;
        const finalizedStatement = relevantTransactions.map(t => {
            if (isCustomer) { currentBalance = currentBalance + (t.credit || 0) - (t.debit || 0); } else { currentBalance = currentBalance + (t.debit || 0) - (t.credit || 0); }
            return { ...t, runningBalance: currentBalance, balanceType: (isCustomer && currentBalance >= 0) ? 'مدين' : (isCustomer && currentBalance < 0) ? 'دائن' : (!isCustomer && currentBalance >= 0) ? 'دائن' : 'مدين' };
        });
        setAccountStatement({ id: contactId, name: contactName, type: contactType, statement: finalizedStatement });
        navigateTo('account_statement'); // 💡 استخدام navigateTo
    }, [invoices, purchases, navigateTo]);

    const deletePurchase = (purchase) => {
    confirmWrapper("⚠️ تحذير: سيتم حذف الفاتورة نهائياً وتحديث المخزون للأصناف الموجودة فقط. هل تريد الاستمرار؟", async () => {
        setLoading(true);
        try {
            if (!db || !userId) throw new Error("Firebase not ready.");
            
            await runTransaction(db, async (t) => {
                // 1. تحديث المخزون للأصناف التي لا تزال موجودة فقط
                if (purchase.items && purchase.items.length > 0) {
                    for (const item of purchase.items) {
                        const ref = doc(db, getCollectionPath("products"), item.id);
                        const snap = await t.get(ref);
                        
                        // إذا كان الصنف موجوداً في المخزن، اخصم الكمية
                        if (snap.exists()) {
                            const currentStock = parseNumber(snap.data().stock);
                            t.update(ref, { stock: currentStock - item.qty });
                        }
                    }
                }

                // 2. عكس حركة الخزينة (إذا كانت نقدية)
                if (purchase.paid > 0 && purchase.paymentMethod === 'cash') {
                    const reasonToFind = `شراء ${purchase.invNum}`;
                    const q = query(collection(db, getCollectionPath("transactions")), where("reason", "==", reasonToFind));
                    const snapshots = await getDocs(q);
                    if (!snapshots.empty) { 
                        snapshots.forEach(docToDelete => t.delete(doc(db, getCollectionPath("transactions"), docToDelete.id))); 
                    } 
                }

                // 3. المسح النهائي للفاتورة
                t.delete(doc(db, getCollectionPath("purchases"), purchase.id));
            });
            customAlert(`تم حذف الفاتورة بنجاح.`, 'success');
        } catch (e) { 
            console.error(e); 
            customAlert(`فشل المسح: ${e.message}`, 'error'); 
        } finally { 
            setLoading(false); 
        }
    });
};
    const deleteInvoice = (invoice) => {
        confirmWrapper("هل أنت متأكد من حذف فاتورة المبيعات؟ سيتم عكس المخزون للأصناف الموجودة فقط.", async () => {
            setLoading(true);
            try {
                if (!db || !userId) throw new Error("Firebase not ready.");
                
                await runTransaction(db, async (t) => {
                    if (invoice.items && invoice.items.length > 0) {
                        for (const item of invoice.items) {
                            const ref = doc(db, getCollectionPath("products"), item.id);
                            const snap = await t.get(ref);
                            
                            // 🛡️ الحماية: إذا كان الصنف محذوفاً من المخزن، لا تحاول زيادة كميته
                            if (snap.exists()) {
                                const currentStock = parseNumber(snap.data().stock);
                                t.update(ref, { stock: currentStock + item.qty });
                            }
                        }
                    }

                    if (invoice.paid > 0 && invoice.paymentMethod === 'cash') {
                        const reasonToFind = invoice.isMaintenance ? `صيانة ${invoice.invNum}` : `بيع ${invoice.invNum}`;
                        const q = query(collection(db, getCollectionPath("transactions")), where("reason", "==", reasonToFind));
                        const snapshots = await getDocs(q);
                        if (!snapshots.empty) { 
                            snapshots.forEach(docToDelete => t.delete(doc(db, getCollectionPath("transactions"), docToDelete.id))); 
                        } 
                    }

                    t.delete(doc(db, getCollectionPath("invoices"), invoice.id));
                });
                customAlert(`تم الحذف بنجاح.`, 'success');
            } catch (e) { 
                console.error(e); 
                customAlert(`خطأ: ${e.message}`, 'error'); 
            } finally { 
                setLoading(false); 
            }
        });
    };
    const addNewProduct = async () => {
        if (!newProdInput.name) return customAlert("أدخل اسم الصنف", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        setLoading(true);
        const existingProduct = products.find(p => p.name.toLowerCase() === newProdInput.name.toLowerCase());
        try {
            if (existingProduct) {
                const prodRef = doc(db, getCollectionPath("products"), existingProduct.id);
                await updateDoc(prodRef, { stock: parseNumber(existingProduct.stock) + parseFloat(newProdInput.stock || 0), price: parseFloat(newProdInput.price || existingProduct.price) });
                customAlert(`تم التحديث.`, 'success');
            } else {
                await addDoc(collection(db, getCollectionPath("products")), { name: newProdInput.name, price: parseFloat(newProdInput.price || 0), stock: parseFloat(newProdInput.stock || 0) });
                customAlert(`تم الإضافة.`, 'success');
            }
            setNewProdInput({ name: '', price: 0, stock: 0 });
        } catch (e) { customAlert("خطأ: " + e.message, 'error'); } finally { setLoading(false); }
    };
    
    const saveExpense = async () => {
        if(!expenseInput.title || expenseInput.amount <= 0) return customAlert("بيانات غير صحيحة.", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        setLoading(true);
        try { await addDoc(collection(db, getCollectionPath("transactions")), { type: 'out', amount: parseFloat(expenseInput.amount), reason: expenseInput.title, date: expenseInput.date, category: 'expense' }); customAlert("تم التسجيل.", 'success'); setExpenseInput({title: '', amount: 0, date: expenseInput.date}); } catch(e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const paySalary = (emp) => confirmWrapper(`صرف راتب ${emp.name}؟`, async () => {
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        setLoading(true);
        try { await addDoc(collection(db, getCollectionPath("transactions")), { type: 'out', amount: parseFloat(emp.salary), reason: `راتب ${emp.name}`, date: defaultDate, category: 'salary' }); customAlert("تم الصرف.", 'success'); } catch(e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    });

    const addEmployee = async () => {
        if(!empInput.name) return customAlert("الاسم مطلوب.", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        setLoading(true);
        try { await addDoc(collection(db, getCollectionPath("employees")), { ...empInput, salary: parseFloat(empInput.salary) || 0 }); customAlert("تم التعيين.", 'success'); setEmpInput({name: '', salary: 0, job: ''}); } catch(e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const addAsset = async () => {
        if (!assetInput.name) return customAlert("اسم الأصل مطلوب", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        setLoading(true);
        try { await addDoc(collection(db, getCollectionPath("assets")), assetInput); customAlert("تم الإضافة", 'success'); setAssetInput({ name: '', type: '', status: 'good', purchaseDate: '' }); } catch(e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const addMaintenance = async () => {
        if(!maintenanceInput.assetId || maintenanceInput.cost <= 0) return customAlert("بيانات غير مكتملة", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        setLoading(true);
        try {
            await runTransaction(db, async (t) => {
                const cost = parseFloat(maintenanceInput.cost);
                if (maintenanceInput.type === 'parts') {
                    const purRef = doc(collection(db, getCollectionPath("purchases")));
                    t.set(purRef, { invNum: `MAINT-${Date.now()}`, supplierId: 'EXTERNAL_MAINT', supplier: 'صيانة خارجية', date: defaultDate, total: cost, paid: cost, remaining: 0, items: [{ name: `صيانة ${maintenanceInput.description}`, qty: 1, cost: cost, total: cost }], type: 'maintenance' });
                    t.set(doc(collection(db, getCollectionPath("transactions"))), { type: 'out', amount: cost, reason: `شراء قطع غيار صيانة`, date: defaultDate, category: 'maintenance' });
                } else {
                    t.set(doc(collection(db, getCollectionPath("transactions"))), { type: 'out', amount: cost, reason: `مصنعية صيانة: ${maintenanceInput.description}`, date: defaultDate, category: 'maintenance' });
                }
                const assetRef = doc(db, getCollectionPath("assets"), maintenanceInput.assetId);
                t.update(assetRef, { status: 'good' });    
            });
            customAlert("تم التسجيل.", 'success'); setMaintenanceInput({ assetId: '', cost: 0, description: '', type: 'parts' });
        } catch(e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const updateTransaction = async () => {
        if (!editingTransId || editingTransAmount <= 0) return customAlert("بيانات خطأ.", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        setLoading(true);
        try { await updateDoc(doc(db, getCollectionPath("transactions"), editingTransId), { amount: parseFloat(editingTransAmount), reason: editingTransReason }); customAlert("تم التعديل.", 'success'); setEditingTransId(null); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const updateProductData = async () => {
        if (!editingProdId) return;
        setLoading(true);
        try { await updateDoc(doc(db, getCollectionPath("products"), editingProdId), { name: editingProdName, price: parseFloat(editingProdPrice) || 0, stock: parseFloat(editingProdStock) || 0 }); customAlert("تم التعديل.", 'success'); setEditingProdId(null); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const updateEmployeeData = async () => {
        if (!editingEmpId) return;
        setLoading(true);
        try { await updateDoc(doc(db, getCollectionPath("employees"), editingEmpId), { salary: parseFloat(editingSalary), name: editingEmpName, job: editingEmpJob }); customAlert("تم التعديل.", 'success'); setEditingEmpId(null); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const addNewContact = async () => {
        if (!contactInput.name) return customAlert("الاسم مطلوب.", 'error');
        if (!db || !userId) return customAlert("Firebase not ready.", 'error');
        setLoading(true);
        try { await addDoc(collection(db, getCollectionPath("contacts")), contactInput); customAlert(`تم الإضافة.`, 'success'); setContactInput({ name: '', phone: '', address: '', type: contactInput.type }); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const updateContact = async () => {
        if (!editingContactId) return;
        setLoading(true);
        try { await updateDoc(doc(db, getCollectionPath("contacts"), editingContactId), editingContactData); customAlert("تم التعديل.", 'success'); setEditingContactId(null); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };
    
    const handleFastContactAdd = async (contactType) => {
        if (!fastContactData.name) return customAlert("الاسم مطلوب.", 'error');
        setLoading(true);
        try { await addDoc(collection(db, getCollectionPath("contacts")), { ...fastContactData, type: contactType, address: '' }); customAlert(`تم الإضافة.`, 'success'); setFastContactData({ name: '', phone: '', type: '' }); setIsAddingContact(false); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const addBom = async () => {
        if(!newBomInput.finishedId || !newBomInput.componentId) return customAlert("بيانات ناقصة.", 'error');
        setLoading(true);
        try { const finished = products.find(p => p.id === newBomInput.finishedId); const comp = products.find(p => p.id === newBomInput.componentId); await addDoc(collection(db, getCollectionPath("bom")), { finishedId: finished.id, finishedProductName: finished.name, componentId: comp.id, componentName: comp.name, qtyNeeded: parseFloat(newBomInput.qty) }); customAlert("تم الإضافة.", 'success'); setNewBomInput({ finishedId: '', componentId: '', qty: 1 }); } catch(e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const updateBom = async () => {
        if (!editingBomId) return;
        setLoading(true);
        try { await updateDoc(doc(db, getCollectionPath("bom"), editingBomId), { qtyNeeded: parseFloat(editingBomQty) }); customAlert("تم التعديل.", 'success'); setEditingBomId(null); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };

    const deleteBom = (bomItem) => {
        confirmWrapper(`حذف الوصفة؟`, async () => { setLoading(true); try { await deleteDoc(doc(db, getCollectionPath("bom"), bomItem.id)); customAlert("تم الحذف.", 'success'); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); } });
    };

    const handlePrint = (invoice, type) => { setPrintInvoice({ ...invoice, type }); setTimeout(() => { window.print(); setPrintInvoice(null); }, 500); };
    const handlePrintReport = (reportType) => { setPrintReport(reportType); setTimeout(() => { window.print(); setPrintReport(null); }, 500); };
    
    // 🌟 دالة سداد مستحقات الموردين (مصروف/صادر)
    const paySupplierDebt = async () => {
        const { supplierId, amount } = supplierPayment;
        const paidAmount = parseFloat(amount || 0);
        const selectedSupplier = suppliers.find(s => s.id === supplierId);

        if (!db || paidAmount <= 0 || !supplierId || !selectedSupplier) return customAlert("بيانات السداد غير صحيحة.", 'error');
        
        const payableInvoices = purchases
            .filter(p => p.supplierId === supplierId && p.remaining > 0)
            .sort((a, b) => new Date(a.date) - new Date(b.date));

        if (payableInvoices.length === 0) return customAlert("لا توجد فواتير مستحقة لهذا المورد.", 'error');

        setLoading(true);
        let remainingToPay = paidAmount;

        try {
            await runTransaction(db, async (t) => {
                for (const invoice of payableInvoices) {
                    if (remainingToPay <= 0) break;

                    const invoiceRef = doc(db, getCollectionPath("purchases"), invoice.id);
                    const amountApplied = Math.min(remainingToPay, invoice.remaining);
                    
                    const newPaid = invoice.paid + amountApplied;
                    const newRemaining = invoice.remaining - amountApplied;

                    t.update(invoiceRef, { paid: newPaid, remaining: newRemaining });
                    remainingToPay -= amountApplied;
                }

                // تسجيل الحركة كصادر من الخزينة
                t.set(doc(collection(db, getCollectionPath("transactions"))), {
                    type: 'out',
                    amount: paidAmount,
                    reason: `سداد مستحقات المورد ${selectedSupplier.name}`,
                    date: defaultDate,
                    category: 'supplier_payment'
                });
            });

            customAlert(`تم سداد ${paidAmount.toFixed(2)} بنجاح للمورد ${selectedSupplier.name}.`, 'success');
            setSupplierPayment({ supplierId: '', amount: 0 });
        } catch (e) {
            console.error(e);
            customAlert(`خطأ في السداد: ${e.message}`, 'error');
        } finally {
            setLoading(false);
        }
    };
    
    // 🌟 دالة تحصيل مديونيات العملاء (وارد)
    const collectCustomerDebt = async () => {
        const { customerId, amount } = customerCollection;
        const collectedAmount = parseFloat(amount || 0);
        const selectedCustomer = customers.find(c => c.id === customerId);

        if (!db || collectedAmount <= 0 || !customerId || !selectedCustomer) return customAlert("بيانات التحصيل غير صحيحة.", 'error');
        
        const receivableInvoices = invoices
            .filter(i => i.customerId === customerId && i.remaining > 0)
            .sort((a, b) => new Date(a.date) - new Date(b.date));

        if (receivableInvoices.length === 0) return customAlert("لا توجد مديونيات مستحقة لهذا العميل.", 'error');

        setLoading(true);
        let remainingToCollect = collectedAmount;

        try {
            await runTransaction(db, async (t) => {
                for (const invoice of receivableInvoices) {
                    if (remainingToCollect <= 0) break;

                    const invoiceRef = doc(db, getCollectionPath("invoices"), invoice.id);
                    const amountApplied = Math.min(remainingToCollect, invoice.remaining);
                    
                    const newPaid = invoice.paid + amountApplied;
                    const newRemaining = invoice.remaining - amountApplied;

                    t.update(invoiceRef, { paid: newPaid, remaining: newRemaining });
                    remainingToCollect -= amountApplied;
                }

                // تسجيل الحركة كوارد في الخزينة
                t.set(doc(collection(db, getCollectionPath("transactions"))), {
                    type: 'in',
                    amount: collectedAmount,
                    reason: `تحصيل مديونية العميل ${selectedCustomer.name}`,
                    date: defaultDate,
                    category: 'customer_collection'
                });
            });

            customAlert(`تم تحصيل ${collectedAmount.toFixed(2)} بنجاح من العميل ${selectedCustomer.name}.`, 'success');
            setCustomerCollection({ customerId: '', amount: 0 });
        } catch (e) {
            console.error(e);
            customAlert(`خطأ في التحصيل: ${e.message}`, 'error');
        } finally {
            setLoading(false);
        }
    };
    
    // === دوال إدارة المستخدمين والدخول ===
    const handleSystemLogin = async () => {
        if (!loginUsername || !loginPassword) return customAlert("بيانات ناقصة", 'error');
        setLoading(true);
        try {
            if (!auth.currentUser) await signInAnonymously(auth);
            const q = query(collection(db, `artifacts/${appId}/system_users`), where("username", "==", loginUsername), where("password", "==", loginPassword));
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                const userData = querySnapshot.docs[0].data();
                setIsLoggedIn(true);
                setUserId(auth.currentUser ? auth.currentUser.uid : 'temp-id');
                setCurrentUserRole(userData.role);
                setCurrentUserName(userData.displayName);
                customAlert(`مرحباً ${userData.displayName}`, 'success');
            } else { customAlert("خطأ في الدخول", 'error'); }
        } catch (error) { console.error(error); customAlert("خطأ في الاتصال", 'error'); } finally { setLoading(false); }
    };

    const handleSelectUserToEdit = (userId) => {
        const user = usersList.find(u => u.id === userId);
        if (user) { setEditingUser(user); setNewUserPassword(''); setNewDisplayName(user.displayName || ''); setNewUsernameInput(user.username || ''); } else { setEditingUser(null); setNewDisplayName(''); setNewUsernameInput(''); }
    };

    const saveUserChanges = async () => {
        if (!editingUser) return;
        
        // 1. التحقق من الصلاحيات (المدير أو التعديل الذاتي)
        const isAdmin = currentUserRole === 'admin';
        const isSelfEdit = editingUser.displayName === currentUserName;

        if (!isAdmin && !isSelfEdit) {
            return customAlert("ليس لديك صلاحية لتعديل بيانات مستخدم آخر.", 'error');
        }
        
        // 2. التحقق من صحة البيانات
        if (!newDisplayName || !newUsernameInput) {
             return customAlert("الاسم الظاهر واسم المستخدم مطلوبان.", 'error');
        }
        
        setLoading(true);
        
        try { 
            const updates = { 
                username: newUsernameInput, 
                displayName: newDisplayName 
            }; 
            
            // تحديث كلمة المرور إذا تم إدخال واحدة جديدة
            if (newUserPassword && newUserPassword.trim() !== "") { 
                updates.password = newUserPassword; 
            } 
            
            await updateDoc(doc(db, `artifacts/${appId}/system_users`, editingUser.id), updates); 
            
            // إذا كان التعديل على المستخدم الحالي، قم بتحديث الاسم الظاهر في الحالة
            if (isSelfEdit) {
                 setCurrentUserName(newDisplayName);
            }
            
            customAlert("تم التحديث بنجاح.", 'success'); 
            // بعد التعديل الذاتي لا يلزم مسح الـ editingUser, لكن نتبعه إذا كان التعديل من المدير
            if (isAdmin && !isSelfEdit) {
                 setEditingUser(null); 
            }
            
        } catch (e) { 
            customAlert(e.message, 'error'); 
        } finally { 
            setLoading(false); 
        }
    };

    const deleteSystemUser = () => {
        if (currentUserRole !== 'admin') {
            return customAlert("صلاحية الحذف متاحة للمدير فقط.", 'error');
        }

        if (!editingUser) return;
        if (editingUser.username === loginUsername) return customAlert("لا يمكنك حذف حسابك الخاص كمدير!", 'warning');
        
        confirmWrapper(`حذف ${editingUser.displayName}؟`, async () => { 
            setLoading(true); 
            try { 
                await deleteDoc(doc(db, `artifacts/${appId}/system_users`, editingUser.id)); 
                customAlert("تم الحذف بنجاح", 'success'); 
                setEditingUser(null); 
            } catch (e) { 
                customAlert(e.message, 'error'); 
            } finally { 
                setLoading(false); 
            } 
        });
    };

    const createNewSystemUser = async () => {
        if (currentUserRole !== 'admin') return customAlert("صلاحية إنشاء المستخدمين متاحة للمدير فقط.", 'error');
        if (!createUsername || !createPassword || !createDisplayName) return customAlert("بيانات ناقصة", 'error');
        if (usersList.some(u => u.username === createUsername)) return customAlert("المستخدم موجود بالفعل", 'error');
        setLoading(true);
        try { await addDoc(collection(db, `artifacts/${appId}/system_users`), { username: createUsername, password: createPassword, displayName: createDisplayName, role: createRole }); customAlert(`تم إنشاء المستخدم`, 'success'); setCreateUsername(''); setCreatePassword(''); setCreateDisplayName(''); } catch (e) { customAlert(e.message, 'error'); } finally { setLoading(false); }
    };
    
// ... (يُرجى الانتقال إلى الجزء التالي) ...
// ... (تابع الجزء الثالث) ...

// ***************************************************************
// 8. دوال الواتساب
// ***************************************************************
// دالة وهمية تمثل توليد ورفع الملف (يجب استبدالها بمنطق حقيقي باستخدام html2pdf.js و Firebase Storage)
const generateAndUploadPDF = async (doc, type) => {
    // محاكاة عملية توليد ورفع الملف بنجاح
    await new Promise(resolve => setTimeout(resolve, 1500)); // محاكاة التأخير
    const mockPdfUrl = window.location.origin + `/invoices-pdf/${doc.id}-${type}.pdf`; 
    
    return mockPdfUrl;
};

const sendWhatsApp = async (doc, type) => {
    setLoading(true);
    
    const phone = type === 'invoice' ? doc.customerPhone : doc.supplierPhone;
    const name = type === 'invoice' ? doc.customer : doc.supplier;
    const docType = type === 'invoice' ? 'فاتورة بيع' : 'فاتورة شراء';
    
    if (!phone) {
        setLoading(false);
        return customAlert(`لا يوجد رقم هاتف مسجل لـ ${name}.`, 'error');
    }
    
    try {
        // 1. توليد الملف ورفعه للحصول على رابط مباشر
        const pdfUrl = await generateAndUploadPDF(doc, type);
        
        // 2. إنشاء رسالة واتساب برابط الملف
        let message = `مرحباً ${name}،\n`;
        message += `يرجى تحميل ${docType} رقم ${doc.invNum} بصيغة PDF عبر الرابط التالي:\n`;
        message += `رابط PDF: ${pdfUrl}`;
        message += `\n\nشكراً لتعاونكم.`;

        const encodedMessage = encodeURIComponent(message);
        // تأكد من تهيئة رقم الهاتف ليناسب معيار واتساب (بدون رموز أو مسافات)
        const formattedPhone = phone.replace(/[^\d]/g, ''); 
        
        const whatsappUrl = `https://wa.me/${formattedPhone}?text=${encodedMessage}`;
        
        window.open(whatsappUrl, '_blank');
        customAlert(`تم تجهيز الرابط. جاري فتح الواتساب.`, 'success');
        
    } catch (error) {
        console.error("WhatsApp Send Error:", error);
        customAlert("فشل في توليد أو رفع الفاتورة كـ PDF.", 'error');
    } finally {
        setLoading(false);
    }
};

    // ==========================================
    // VIEW 1: LOGIN SCREEN
    // ==========================================
    if (!isLoggedIn) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-gray-900 relative overflow-hidden" dir="rtl">
                <div className="absolute inset-0 z-0 opacity-5 pointer-events-none" style={{ backgroundImage: `url(${COMPANY_DATA.logoUrl})`, backgroundRepeat: 'repeat', backgroundSize: '300px' }}></div>
                <div className="w-full max-w-md p-8 space-y-6 bg-white rounded-3xl shadow-2xl z-10 border border-gray-100 transform transition-transform duration-300 hover:scale-[1.02] animate-fade-in">
                    <div className="text-center mb-6">
                        <img src={COMPANY_DATA.logoUrl} alt="Logo" className="h-24 mx-auto mb-3 object-contain rounded-full border-4 border-blue-600 p-1 bg-white" />
                        <h2 className="text-4xl font-extrabold text-blue-800">{COMPANY_DATA.appName}</h2>
                        <p className="text-sm text-gray-500 mt-2">نظام تخطيط موارد المؤسسة</p>
                    </div>
                    <div className="space-y-5">
                        <input type="text" placeholder="اسم المستخدم" className="w-full p-4 border border-gray-300 rounded-xl focus:ring-blue-500 focus:border-blue-500 transition shadow-sm" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} />
                        <input type="password" placeholder="كلمة المرور" className="w-full p-4 border border-gray-300 rounded-xl focus:ring-blue-500 focus:border-blue-500 transition shadow-sm" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} />
                        {alertMessage && <div className="text-red-600 bg-red-50 p-3 rounded-lg font-medium text-center">{alertMessage.message}</div>}
                        <button className="w-full p-4 bg-blue-600 text-white font-bold text-lg rounded-xl shadow-lg hover:bg-blue-700 transition duration-300 transform hover:scale-[1.01]" onClick={handleSystemLogin}>
                            {loading ? 'جاري التحميل...' : 'دخول النظام'}
                        </button>
                    </div>
                    <div className="text-center text-xs text-gray-400 mt-6 border-t pt-4">
                        تصميم وتطوير: **{COMPANY_DATA.developerName}** <br/> {COMPANY_DATA.developerPhone}
                    </div>
                </div>
            </div>
        );
    }

    // ==========================================
    // VIEW 2: PRINT INVOICE
    // ==========================================
    if (printInvoice) {
        return (
            <div className="p-4 md:p-8 max-w-4xl mx-auto print-container relative" style={{ direction: 'rtl' }}>
                <div className="flex justify-between items-start border-b-4 border-gray-800 pb-4 mb-6">
                    <div className="flex items-center">
                        <img src={COMPANY_DATA.logoUrl} alt="Company Logo" className="h-16 w-16 md:h-24 md:w-24 object-contain ml-4" />
                        <div>
                            <h2 className="text-xl md:text-3xl font-bold text-gray-800">فاتورة {printInvoice.type === 'purchase' ? 'مشتريات' : (printInvoice.type === 'service' ? 'صيانة' : 'مبيعات')}</h2>
                            <p className="text-xs md:text-sm text-gray-600 mt-1">{COMPANY_DATA.appName}</p>
                        </div>
                    </div>
                    <div className="text-left">
                        <p className="text-sm md:text-lg font-semibold">رقم الفاتورة: {printInvoice.invNum}</p>
                        <p className="text-xs md:text-sm">التاريخ: {printInvoice.date}</p>
                    </div>
                </div>

                <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <p className="font-bold text-gray-700">العميل / المورد:</p>
                        <p>{printInvoice.type === 'purchase' ? printInvoice.supplier : printInvoice.customer}</p>
                        <p>{printInvoice.type === 'purchase' ? printInvoice.supplierPhone : printInvoice.customerPhone}</p>
                    </div>
                    <div className="text-left">
                        {printInvoice.type === 'service' && <p className="font-bold text-gray-700">بيانات الجهاز: {printInvoice.deviceInfo}</p>}
                        <p className="font-bold text-gray-700">طريقة الدفع: {printInvoice.paymentMethod === 'cash' ? 'نقدي' : 'آجل'}</p>
                        {printInvoice.remaining > 0 && <p className="font-bold text-red-600">تاريخ الاستحقاق: {printInvoice.dueDate || 'غير محدد'}</p>}
                    </div>
                </div>

                <h3 className="text-lg md:text-xl font-semibold border-b-2 border-gray-700 pb-2 mb-4">تفاصيل الأصناف</h3>
                <table className="w-full border-collapse text-xs md:text-sm mb-8">
                    <thead>
                        <tr className="bg-gray-100">
                            <th className="border p-2 text-right">الصنف</th>
                            <th className="border p-2 text-center">الكمية</th>
                            <th className="border p-2 text-center">السعر</th>
                            <th className="border p-2 text-center">الإجمالي</th>
                        </tr>
                    </thead>
                    <tbody>
                        {printInvoice.items.map((item, index) => (
                            <tr key={index}>
                                <td className="border p-2">{item.name}</td>
                                <td className="border p-2 text-center">{item.qty}</td>
                                <td className="border p-2 text-center">{(item.price || item.cost).toFixed(2)}</td>
                                <td className="border p-2 text-center font-semibold">{item.total.toFixed(2)}</td>
                            </tr>
                        ))}
                        {printInvoice.type === 'service' && printInvoice.laborCost > 0 && (
                            <tr className="bg-yellow-50 font-semibold">
                                <td className="border p-2">مصنعية / خدمة</td>
                                <td className="border p-2 text-center">1</td>
                                <td className="border p-2 text-center">{printInvoice.laborCost.toFixed(2)}</td>
                                <td className="border p-2 text-center">{printInvoice.laborCost.toFixed(2)}</td>
                            </tr>
                        )}
                    </tbody>
                </table>
                
                <div className="flex justify-end mb-12">
                    <div className="w-full md:w-80 p-4 border-2 border-gray-800 rounded-lg bg-gray-50">
                        <p className="flex justify-between font-bold text-lg border-b pb-2"><span>الإجمالي:</span> <span>{printInvoice.total.toFixed(2)}</span></p>
                        <p className="flex justify-between text-lg mt-2"><span>المدفوع:</span> <span>{printInvoice.paid.toFixed(2)}</span></p>
                        <p className="flex justify-between font-extrabold text-xl border-t-2 border-gray-800 pt-2 mt-2"><span>المتبقي:</span> <span>{printInvoice.remaining.toFixed(2)}</span></p>
                    </div>
                </div>
                
                <div className="fixed bottom-0 w-full text-center text-xs text-gray-500 border-t pt-2 pb-4" style={{left:0, right:0}}>
                    <p>تم إصدار الفاتورة بواسطة نظام {COMPANY_DATA.appName}</p>
                    <p dir="ltr">Design & Dev by: {COMPANY_DATA.developerName} | {COMPANY_DATA.developerPhone}</p>
                </div>
            </div>
        );
    }

    // ==========================================
    // VIEW 3: PRINT REPORT
    // ==========================================
    if (printReport) {
        return (
            <div className="p-4 md:p-8 max-w-4xl mx-auto print-container relative">
                <div className="text-center mb-8 border-b-2 pb-4">
                    <img src={COMPANY_DATA.logoUrl} alt="Logo" className="h-16 mx-auto mb-2" />
                    <h2 className="text-2xl font-bold">{printReport === 'income' ? 'قائمة الدخل' : 'الميزانية العمومية'}</h2>
                    <p className="text-gray-600">تاريخ التقرير: {new Date().toLocaleDateString()}</p>
                </div>
                
                {printReport === 'income' && (
                    <table className="w-full border-collapse mt-4 text-sm">
                        <tbody>
                            <tr className="border-b"><td className="p-2">إجمالي المبيعات</td><td className="text-right p-2">{incomeStatement.totalSales.toFixed(2)}</td></tr>
                            <tr className="border-b"><td className="p-2">(-) تكلفة المبيعات</td><td className="text-right p-2 text-red-600">({incomeStatement.totalPurchases.toFixed(2)})</td></tr>
                            <tr className="bg-gray-200 font-bold"><td className="p-2">مجمل الربح</td><td className="text-right p-2">{incomeStatement.grossProfit.toFixed(2)}</td></tr>
                            <tr className="border-b"><td className="p-2">(-) المصروفات</td><td className="text-right p-2 text-red-600">({incomeStatement.totalExpenses.toFixed(2)})</td></tr>
                            <tr className="bg-black text-white font-bold"><td className="p-2">صافي الربح</td><td className="text-right p-2">{incomeStatement.netProfit.toFixed(2)}</td></tr>
                        </tbody>
                    </table>
                )}

                {printReport === 'balance' && (
                    <div>
                        <h3 className="font-bold border-b mt-6">الأصول</h3>
                        <table className="w-full text-sm">
                            <tbody>
                                <tr><td className="p-2">نقدية</td><td className='font-semibold'>{balanceSheet.cash.toFixed(2)}</td></tr>
                                <tr><td className="p-2">مخزون</td><td className='font-semibold'>{balanceSheet.inventoryValue.toFixed(2)}</td></tr>
                                <tr><td className="p-2">مدينون</td><td className='font-semibold'>{balanceSheet.receivables.toFixed(2)}</td></tr>
                                <tr><td className="p-2">أصول ثابتة</td><td className='font-semibold'>{balanceSheet.assetsValue.toFixed(2)}</td></tr>
                                <tr className="bg-gray-200 font-bold"><td>إجمالي الأصول</td><td className="text-right">{balanceSheet.totalAssets.toFixed(2)}</td></tr>
                            </tbody>
                        </table>
                        <h3 className="font-bold border-b mt-6">الخصوم والملكية</h3>
                        <table className="w-full text-sm">
                            <tbody>
                                <tr><td className="p-2">دائنون</td><td className='font-semibold'>{balanceSheet.payables.toFixed(2)}</td></tr>
                                <tr><td className="p-2">حقوق ملكية</td><td className='font-semibold'>{balanceSheet.equity.toFixed(2)}</td></tr>
                                <tr className="bg-black text-white font-bold"><td>الإجمالي</td><td className="text-right">{(balanceSheet.totalLiabilities + balanceSheet.equity).toFixed(2)}</td></tr>
                            </tbody>
                        </table>
                    </div>
                )}
                <div className="fixed bottom-0 w-full text-center text-xs text-gray-500 border-t pt-2 pb-4" style={{left:0, right:0}}>
                    <p dir="ltr">System Developed by: {COMPANY_DATA.developerName} ({COMPANY_DATA.developerPhone})</p>
                </div>
            </div>
        );
    }
    
    // ==========================================
    // VIEW 4: MAIN APP INTERFACE
    // ==========================================
    return (
        <div className="min-h-screen flex bg-gray-50 text-right font-sans relative overflow-x-hidden" dir="rtl">
            {/* 1. Watermark Background */}
            <div className="fixed inset-0 z-0 opacity-5 pointer-events-none" style={{ backgroundImage: `url(${COMPANY_DATA.logoUrl})`, backgroundRepeat: 'repeat', backgroundSize: '300px' }}></div>

            {/* Modals & Overlays */}
            {loading && <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900 bg-opacity-50"><div className="p-6 bg-white rounded-xl shadow-2xl font-bold text-lg text-blue-700 border-t-4 border-blue-700 animate-pulse">جاري المعالجة...</div></div>}
            {alertMessage && <div className={`fixed top-4 right-1/2 transform translate-x-1/2 z-50 p-4 rounded-xl shadow-2xl font-bold transition-all duration-300 animate-slide-in-down`} style={{ background: alertMessage.type === 'success' ? '#10B981' : '#EF4444', color: 'white' }}>{alertMessage.message}</div>}
            {confirmAction && <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900 bg-opacity-50"><div className="p-8 bg-white rounded-xl shadow-2xl max-w-sm w-full animate-zoom-in"><p className="text-xl font-bold mb-6 text-gray-800">{confirmAction.message}</p><div className="flex justify-end space-x-3 space-x-reverse"><button className="px-5 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-semibold transition" onClick={confirmAction.onConfirm}>تأكيد</button><button className="px-5 py-2 bg-gray-300 text-gray-800 rounded-lg hover:bg-gray-400 font-semibold transition" onClick={() => setConfirmAction(null)}>إلغاء</button></div></div></div>}
            
            {isAddingContact && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900 bg-opacity-50">
                    <div className="p-6 bg-white rounded-xl shadow-2xl max-w-sm w-full animate-slide-in-up">
                        <h4 className="text-xl font-semibold mb-4 border-b pb-2">جهة اتصال سريعة</h4>
                        <input type="text" className="w-full p-3 border mb-4 rounded-lg focus:ring-blue-500" value={fastContactData.name} onChange={e => setFastContactData({...fastContactData, name: e.target.value})} placeholder="الاسم (مطلوب)" />
                        <input type="text" className="w-full p-3 border mb-6 rounded-lg focus:ring-blue-500" value={fastContactData.phone} onChange={e => setFastContactData({...fastContactData, phone: e.target.value})} placeholder="الهاتف" />
                        <div className="flex justify-end space-x-3 space-x-reverse">
                            <button className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold transition" onClick={() => handleFastContactAdd(fastContactData.type)}>حفظ</button>
                            <button className="px-5 py-2 bg-gray-300 rounded-lg hover:bg-gray-400 font-semibold transition" onClick={() => setIsAddingContact(false)}>إلغاء</button>
                        </div>
                    </div>
                </div>
            )}
            
            {/* 2. Sidebar (Menu) - Responsive & Animated */}
            <div className={`fixed inset-y-0 right-0 z-50 transition-transform duration-300 ease-in-out ${isSidebarOpen ? 'translate-x-0 w-full' : 'translate-x-full w-64'} md:relative md:translate-x-0 md:w-64 bg-gray-800 text-white p-4 flex flex-col space-y-2 no-print shadow-2xl md:flex`}>
                 {/* زر إغلاق يظهر في الموبايل */}
                 <button className="md:hidden text-white absolute top-4 left-4 text-3xl font-light opacity-80 hover:opacity-100 transition" onClick={() => setIsSidebarOpen(false)}>&times;</button>

                <div className="text-center mb-4 pt-8 md:pt-0 pb-4 border-b border-gray-700">
                    <img src={COMPANY_DATA.logoUrl} alt="Logo" className="h-16 mx-auto mb-2 object-contain bg-white rounded-full p-1 shadow-inner" />
                    <h2 className="text-xl font-bold text-blue-300">{COMPANY_DATA.appName}</h2>
                </div>
                
                <div className="p-3 bg-green-700 rounded-xl font-extrabold text-lg text-center mb-4 shadow-md border-b-2 border-green-400">💰 الخزينة: {getTreasuryBalance().toFixed(2)}</div>
                
                {[
                    { key: 'dashboard', label: '📊 لوحة التحكم' },
                    { key: 'financials', label: '📈 القوائم المالية' },
                    { key: 'sales', label: '🛒 المبيعات والصيانة' },
                    { key: 'sales_log', label: '🗂️ سجل المبيعات' },
                    { key: 'purchases', label: '🚚 المشتريات' },
                    { key: 'purchase_log', label: '🗂️ سجل المشتريات' },
                    { key: 'production', label: '⚙️ التصنيع' },
                    { key: 'assets', label: '🏗️ الأصول والصيانة' },
                    { key: 'store', label: '📦 المخزون' },
                    { key: 'treasury', label: '💰 الخزينة والمصاريف' },
                    { key: 'hr', label: '👔 الموظفين' },
                    { key: 'debts', label: '📉 الديون' },
                    { key: 'contacts', label: '📞 جهات الاتصال' },
                    { key: 'settings', label: '🔒 الإعدادات' },
                ].map(item => (
                    <button 
                        key={item.key} 
                        className={`p-3 text-base font-medium rounded-lg transition duration-200 text-right transform hover:translate-x-1 ${activeSection === item.key ? 'bg-blue-600 text-white font-bold shadow-lg' : 'hover:bg-gray-700'}`} 
                        onClick={() => navigateTo(item.key)} // 💡 تم تصحيحه لـ navigateTo
                    >
                        {item.label}
                    </button>
                ))}

                {/* 🌟 زر الخروج */}
                <button 
                    className="p-3 text-base font-bold rounded-lg transition duration-200 text-right mt-4 bg-red-600 hover:bg-red-700 text-white shadow-lg" 
                    onClick={handleLogout}
                >
                    🚪 الخروج من الحساب
                </button>
                
                <div className="mt-auto pt-6 text-center text-xs text-gray-500">
                    <p className="mb-1 text-gray-400">Design & Dev by:</p>
                    <p className="font-bold text-gray-300">{COMPANY_DATA.developerName}</p>
                    <p>{COMPANY_DATA.developerPhone}</p>
                </div>
            </div>

            {/* Mobile Sidebar Overlay */}
            {isSidebarOpen && <div className="fixed inset-0 bg-black opacity-50 z-40 md:hidden transition-opacity duration-300" onClick={() => setIsSidebarOpen(false)}></div>}


            <div className="flex-1 flex flex-col h-screen z-10">
                {/* Mobile Header and Hamburger Button */}
                <div className="p-4 bg-white shadow-lg md:hidden flex justify-between items-center no-print border-b border-gray-200">
                    <h1 className="text-lg font-bold text-gray-800">{COMPANY_DATA.appName}</h1>
                    <button className="text-gray-800 text-3xl hover:text-blue-600 transition" onClick={() => setIsSidebarOpen(true)}>☰</button>
                </div>
                
                <div className="flex-1 p-4 md:p-8 overflow-y-auto">
                    
                    {/* 🌟 زر الرجوع للخلف - يظهر إذا كان هناك سجل سابق */}
                    {historyStack.length > 1 && activeSection !== 'dashboard' && (
                        <button 
                            className="flex items-center space-x-2 space-x-reverse mb-6 px-4 py-2 bg-gray-300 rounded-lg font-semibold hover:bg-gray-400 transition transform hover:scale-[1.01] no-print"
                            onClick={goBack}
                        >
                            ⬅️ رجوع للخلف ({historyStack.length - 1})
                        </button>
                    )}

                    {/* Dashboard */}
                    {activeSection === 'dashboard' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold mb-6 border-b pb-2">📊 لوحة التحكم والبحث العام</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-6">
                                <div className="bg-white p-5 rounded-xl shadow-lg border-r-4 border-blue-500 transform transition-transform duration-300 hover:scale-[1.03]"><p className="text-gray-600 font-semibold">مبيعات اليوم</p><p className="text-4xl font-extrabold text-blue-700 mt-2">{invoices.filter(i => i.date === defaultDate).length}</p></div>
                                <div className="bg-white p-5 rounded-xl shadow-lg border-r-4 border-green-500 transform transition-transform duration-300 hover:scale-[1.03]"><p className="text-gray-600 font-semibold">صافي الربح</p><p className={`text-4xl font-extrabold mt-2 ${incomeStatement.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>{incomeStatement.netProfit.toFixed(2)}</p></div>
                                <div className="bg-white p-5 rounded-xl shadow-lg border-r-4 border-yellow-500 transform transition-transform duration-300 hover:scale-[1.03]"><p className="text-gray-600 font-semibold">الموظفين</p><p className="text-4xl font-extrabold text-yellow-700 mt-2">{employees.length}</p></div>
                            </div>
                            <div className="flex space-x-2 space-x-reverse bg-white p-4 rounded-xl shadow-lg mt-8">
                                <input className="flex-grow p-3 border border-gray-300 rounded-lg focus:ring-blue-500" placeholder="بحث شامل..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                                <button className="px-6 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition" onClick={handleGlobalSearch}>بحث</button>
                            </div>
                            {searchResults.length > 0 && <div className="bg-white p-4 rounded-xl shadow-lg mt-6"><h4 className="font-bold mb-2">نتائج البحث</h4><table className="min-w-full"><tbody className="divide-y">{searchResults.map((r,i)=><tr key={i} className="hover:bg-gray-50 transition">
                                <td className="p-3 text-gray-700">{r.name}</td>
                                <td className="p-3 text-sm font-medium">{r.type}</td>
                                <td className="p-3"><button className="bg-yellow-500 text-white px-3 py-1 rounded-lg text-sm hover:bg-yellow-600 transition" onClick={()=>{navigateTo(r.link);}}>عرض</button></td> {/* 💡 تم تصحيحه لـ navigateTo */}
                            </tr>)}</tbody></table></div>}
                        </div>
                    )}

                    {/* Financials */}
                    {activeSection === 'financials' && (
                        <div className="space-y-8 animate-fade-in-up">
                            <h3 className="text-3xl font-bold mb-6 border-b pb-2">📈 القوائم المالية</h3>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <div className="bg-white p-6 rounded-xl shadow-2xl border-l-4 border-blue-500">
                                    <div className="flex justify-between mb-4"><h4 className="text-xl font-bold text-blue-800">قائمة الدخل</h4><button className="bg-blue-500 text-white px-3 py-1 rounded-lg hover:bg-blue-600 transition" onClick={()=>handlePrintReport('income')}>طباعة</button></div>
                                    <table className="w-full text-right text-base md:text-lg"><tbody>
                                        <tr className="border-b"><td>المبيعات</td><td className="text-green-600 font-bold">{incomeStatement.totalSales.toFixed(2)}</td></tr>
                                        <tr className="border-b"><td>ت. المبيعات</td><td className="text-red-600 font-bold">({incomeStatement.totalPurchases.toFixed(2)})</td></tr>
                                        <tr className="bg-blue-50 font-extrabold text-lg"><td>مجمل الربح</td><td className="text-blue-600">{incomeStatement.grossProfit.toFixed(2)}</td></tr>
                                        <tr className="border-b"><td>المصروفات</td><td className="text-red-600 font-bold">({incomeStatement.totalExpenses.toFixed(2)})</td></tr>
                                        <tr className="bg-blue-800 text-white font-extrabold text-xl md:text-2xl"><td>صافي الربح</td><td>{incomeStatement.netProfit.toFixed(2)}</td></tr>
                                    </tbody></table>
                                </div>
                                <div className="bg-white p-6 rounded-xl shadow-2xl border-l-4 border-green-500">
                                    <div className="flex justify-between mb-4"><h4 className="text-xl font-bold text-green-800">الميزانية</h4><button className="bg-green-500 text-white px-3 py-1 rounded-lg hover:bg-green-600 transition" onClick={()=>handlePrintReport('balance')}>طباعة</button></div>
                                    <h5 className="font-bold mt-2 border-b pb-1">الأصول</h5>
                                    <table className="w-full text-right text-sm"><tbody>
                                        <tr><td>نقدية</td><td className='font-semibold'>{balanceSheet.cash.toFixed(2)}</td></tr>
                                        <tr><td>مخزون</td><td className='font-semibold'>{balanceSheet.inventoryValue.toFixed(2)}</td></tr>
                                        <tr><td>مدينون</td><td className='font-semibold'>{balanceSheet.receivables.toFixed(2)}</td></tr>
                                        <tr><td>أصول</td><td className='font-semibold'>{balanceSheet.assetsValue.toFixed(2)}</td></tr>
                                        <tr className="font-bold bg-gray-100"><td>إجمالي الأصول</td><td className="text-right">{balanceSheet.totalAssets.toFixed(2)}</td></tr>
                                    </tbody></table>
                                    <h5 className="font-bold mt-4 border-b pb-1">الخصوم</h5>
                                    <table className="w-full text-right text-sm"><tbody>
                                        <tr><td>دائنون</td><td className='font-semibold'>{balanceSheet.payables.toFixed(2)}</td></tr>
                                        <tr><td>ملكية</td><td className='font-semibold'>{balanceSheet.equity.toFixed(2)}</td></tr>
                                        <tr className="font-bold bg-green-800 text-white"><td>الإجمالي</td><td className="text-right">{(balanceSheet.totalLiabilities + balanceSheet.equity).toFixed(2)}</td></tr>
                                    </tbody></table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Sales */}
                    {activeSection === 'sales' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">🛒 فاتورة {salesInput.isMaintenance ? 'صيانة' : 'بيع'}</h3>
                            <div className="flex space-x-4 space-x-reverse mb-4"><button className={`px-5 py-2 rounded-xl font-semibold transition duration-200 ${!salesInput.isMaintenance ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-200 hover:bg-gray-300'}`} onClick={() => setSalesInput({...salesInput, isMaintenance: false})}>بيع أصناف</button><button className={`px-5 py-2 rounded-xl font-semibold transition duration-200 ${salesInput.isMaintenance ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-200 hover:bg-gray-300'}`} onClick={() => setSalesInput({...salesInput, isMaintenance: true})}>صيانة / خدمة</button></div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-white p-6 rounded-xl shadow-lg border-t-4 border-blue-500">
                                <div className="flex space-x-2 space-x-reverse items-center">
                                    <select value={salesInput.customerId} onChange={e => setSalesInput({...salesInput, customerId: e.target.value})} className="flex-grow p-3 border rounded-lg focus:ring-blue-500"><option value="">* اختر العميل</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                                    <button className="bg-yellow-500 text-white px-3 py-3 rounded-lg hover:bg-yellow-600 transition font-bold" onClick={() => { setFastContactData({ name: '', phone: '', type: 'customer' }); setIsAddingContact(true); }}>+</button>
                                </div>
                                <input type="date" value={salesInput.date} onChange={e => setSalesInput({...salesInput, date: e.target.value})} className="p-3 border rounded-lg focus:ring-blue-500"/>
                                <select value={salesInput.paymentMethod} onChange={e => setSalesInput({...salesInput, paymentMethod: e.target.value})} className="p-3 border rounded-lg focus:ring-blue-500"><option value="cash">نقدي</option><option value="credit">آجل</option></select>
                                {salesInput.paymentMethod === 'credit' && <input type="date" value={salesInput.dueDate} onChange={e => setSalesInput({...salesInput, dueDate: e.target.value})} className="p-3 border rounded-lg focus:ring-blue-500"/>}
                                {salesInput.isMaintenance && <input placeholder="بيانات الجهاز / العطل" value={salesInput.deviceInfo} onChange={e => setSalesInput({...salesInput, deviceInfo: e.target.value})} className="p-3 border rounded-lg focus:ring-blue-500 lg:col-span-3"/>}
                            </div>
                            
                            <div className="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4 md:space-x-reverse bg-gray-100 p-6 rounded-xl shadow-inner border border-gray-200">
                                <select value={itemInput.id} onChange={e => setItemInput({...itemInput, id: e.target.value})} className="flex-grow p-3 border rounded-lg focus:ring-blue-500"><option value="">اختر صنف للبيع</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} (رصيد: {p.stock})</option>)}</select>
                                <input type="number" placeholder="كمية" value={itemInput.qty} onChange={e => setItemInput({...itemInput, qty: e.target.value})} className="w-full md:w-28 p-3 border rounded-lg focus:ring-blue-500"/>
                                <button className="px-6 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition transform hover:scale-[1.05]" onClick={addToSalesCart}>+ إضافة</button>
                            </div>

                            {salesInput.isMaintenance && 
                                <div className="flex justify-end items-center bg-white p-4 rounded-xl shadow border-t border-gray-200">
                                    <label className="ml-4 font-semibold text-gray-700">تكلفة المصنعية:</label>
                                    <input type="number" className="border p-3 rounded-lg w-32 focus:ring-blue-500" value={salesInput.laborCost} onChange={e => setSalesInput({...salesInput, laborCost: e.target.value})} />
                                </div>
                            }

                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th><th>حذف</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{salesCart.map((i,x) => 
                                        <tr key={x} className="text-center hover:bg-blue-50 transition"><td>{i.name}</td><td>{i.qty}</td><td>{i.price}</td><td>{i.total}</td><td><button className="text-red-600 hover:text-red-800 transition" onClick={() => removeFromSalesCart(x)}>X</button></td></tr>
                                    )}</tbody>
                                </table>
                            </div>

                            <div className="flex flex-col md:flex-row justify-between items-center bg-blue-100 p-6 rounded-xl shadow-2xl border-t-4 border-blue-600">
                                <h3 className="text-xl md:text-3xl font-extrabold text-blue-800 mb-4 md:mb-0">الإجمالي: {(salesCart.reduce((a,b)=>a+b.total,0) + parseFloat(salesInput.laborCost||0)).toFixed(2)}</h3>
                                <div className="flex space-x-4 space-x-reverse w-full md:w-auto">
                                    <input type="number" placeholder="المدفوع" className="p-3 border rounded-lg w-full md:w-32 focus:ring-green-500" value={salesInput.paid} onChange={e => setSalesInput({...salesInput, paid: e.target.value})}/>
                                    <button className="px-6 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition w-full md:w-auto transform hover:scale-[1.05]" onClick={saveSalesInvoice}>حفظ الفاتورة</button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Sales Log */}
                    {activeSection === 'sales_log' && 
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">🗂️ سجل المبيعات</h3>
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>رقم</th><th>عميل</th><th>تاريخ</th><th>إجمالي</th><th>متبقي</th><th>نوع</th><th>طباعة</th><th>واتساب</th><th>حذف</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{invoices.map(i => 
                                        <tr key={i.id} className="hover:bg-gray-50 transition">
                                            <td className="p-3 font-semibold">{i.invNum}</td>
                                            <td>{i.customer}</td>
                                            <td>{i.date}</td>
                                            <td className="font-bold text-blue-600">{i.total.toFixed(2)}</td>
                                            <td className={`font-bold ${i.remaining > 0 ? 'text-red-600' : 'text-green-600'}`}>{i.remaining.toFixed(2)}</td>
                                            <td>{i.type === 'service' ? 'صيانة' : 'بيع'}</td>
                                            <td><button className="text-blue-600 hover:text-blue-800 transition" onClick={()=>handlePrint(i, i.type)}>طباعة</button></td>
                                            <td><button className="text-green-600 hover:text-green-800 transition" onClick={() => sendWhatsApp(i, 'invoice')}>واتساب PDF</button></td>
                                            <td><button className="text-red-600 hover:text-red-800 transition" onClick={()=>deleteInvoice(i)}>مسح</button></td>
                                        </tr>
                                    )}</tbody>
                                </table>
                            </div>
                        </div>
                    }

                    {/* Purchases */}
                    {activeSection === 'purchases' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">🚚 فاتورة مشتريات</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-white p-6 rounded-xl shadow-lg border-t-4 border-yellow-500">
                                <div className="flex space-x-2 space-x-reverse items-center">
                                    <select value={purchaseInput.supplierId} onChange={e=>setPurchaseInput({...purchaseInput, supplierId: e.target.value})} className="flex-grow p-3 border rounded-lg focus:ring-yellow-500"><option value="">* اختر المورد</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                                    <button className="bg-yellow-500 text-white px-3 py-3 rounded-lg hover:bg-yellow-600 transition font-bold" onClick={() => { setFastContactData({ name: '', phone: '', type: 'supplier' }); setIsAddingContact(true); }}>+</button>
                                </div>
                                <input type="date" value={purchaseInput.date} onChange={e => setPurchaseInput({...purchaseInput, date: e.target.value})} className="p-3 border rounded-lg focus:ring-yellow-500"/>
                                <select value={purchaseInput.paymentMethod} onChange={e => setPurchaseInput({...purchaseInput, paymentMethod: e.target.value})} className="p-3 border rounded-lg focus:ring-yellow-500"><option value="cash">نقدي</option><option value="credit">آجل</option></select>
                                
                                {purchaseInput.paymentMethod === 'credit' && (
                                    <input 
                                        type="date" 
                                        value={purchaseInput.dueDate} 
                                        onChange={e => setPurchaseInput({...purchaseInput, dueDate: e.target.value})} 
                                        className="p-3 border rounded-lg focus:ring-red-500"
                                        placeholder="تاريخ الاستحقاق"
                                    />
                                )}
                            </div>
                            <div className="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4 md:space-x-reverse bg-gray-100 p-6 rounded-xl shadow-inner border border-gray-200">
                                <select value={itemInput.id} onChange={e=>setItemInput({...itemInput, id: e.target.value})} className="flex-grow p-3 border rounded-lg focus:ring-yellow-500"><option value="">اختر صنف للشراء</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
                                <input type="number" placeholder="كمية" value={itemInput.qty} onChange={e=>setItemInput({...itemInput, qty: e.target.value})} className="w-full md:w-28 p-3 border rounded-lg focus:ring-yellow-500"/>
                                <input type="number" placeholder="تكلفة الوحدة" value={purchaseItemCost} onChange={e=>setPurchaseItemCost(e.target.value)} className="w-full md:w-36 p-3 border rounded-lg focus:ring-yellow-500"/>
                                <button className="px-6 bg-yellow-600 text-white rounded-lg font-bold hover:bg-yellow-700 transition transform hover:scale-[1.05]" onClick={addToPurchaseCart}>+ إضافة</button>
                            </div>
                            
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>صنف</th><th>كمية</th><th>تكلفة الوحدة</th><th>إجمالي</th><th>حذف</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{purchaseCart.map((i,x)=><tr key={x} className="hover:bg-yellow-50 transition"><td>{i.name}</td><td>{i.qty}</td><td>{i.cost}</td><td>{i.total}</td><td><button className="text-red-600 hover:text-red-800 transition" onClick={()=>removeFromPurchaseCart(x)}>X</button></td></tr>)}</tbody>
                                </table>
                            </div>

                            <div className="flex flex-col md:flex-row justify-between items-center bg-yellow-100 p-6 rounded-xl shadow-2xl border-t-4 border-yellow-600">
                                <h3 className="text-xl md:text-3xl font-extrabold text-yellow-800 mb-4 md:mb-0">الإجمالي: {purchaseCart.reduce((a,b)=>a+b.total,0).toFixed(2)}</h3>
                                <div className="flex space-x-4 space-x-reverse w-full md:w-auto">
                                    <input type="number" placeholder="المدفوع" className="p-3 border rounded-lg w-full md:w-32 focus:ring-green-500" value={purchaseInput.paid} onChange={e => setPurchaseInput({...purchaseInput, paid: e.target.value})}/>
                                    <button className="px-6 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition w-full md:w-auto transform hover:scale-[1.05]" onClick={savePurchaseInvoice}>حفظ الفاتورة</button>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeSection === 'purchase_log' && 
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">🗂️ سجل المشتريات</h3>
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>رقم</th><th>مورد</th><th>تاريخ</th><th>إجمالي</th><th>متبقي</th><th>نوع</th><th>طباعة</th><th>واتساب</th><th>حذف</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{purchases.map(p=><tr key={p.id} className="hover:bg-gray-50 transition">
                                        <td className="p-3 font-semibold">{p.invNum}</td>
                                        <td>{p.supplier}</td>
                                        <td>{p.date}</td>
                                        <td className="font-bold text-yellow-600">{p.total.toFixed(2)}</td>
                                        <td className={`font-bold ${p.remaining > 0 ? 'text-red-600' : 'text-green-600'}`}>{p.remaining.toFixed(2)}</td>
                                        <td>{p.type}</td>
                                        <td><button className="text-blue-600 hover:text-blue-800 transition" onClick={()=>handlePrint(p, 'purchase')}>طباعة</button></td>
                                        <td><button className="text-green-600 hover:text-green-800 transition" onClick={() => sendWhatsApp(p, 'purchase_invoice')}>واتساب PDF</button></td>
                                        <td><button className="text-red-600 hover:text-red-800 transition" onClick={()=>deletePurchase(p)}>مسح</button></td>
                                    </tr>)}</tbody>
                                </table>
                            </div>
                        </div>
                    }

                    {/* Production */}
                    {activeSection === 'production' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">⚙️ التصنيع وقائمة المواد (BOM)</h3>
                            <div className="bg-blue-50 p-6 rounded-xl shadow-lg border-l-4 border-blue-500">
                                <h4 className="font-bold mb-4 text-blue-800">تنفيذ تصنيع</h4>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <select className="p-3 border rounded-lg focus:ring-blue-500" value={prodInput.productId} onChange={e=>setProdInput({...prodInput, productId: e.target.value})}><option value="">* منتج نهائي</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
                                    <input type="number" className="p-3 border rounded-lg focus:ring-blue-500" placeholder="* الكمية" value={prodInput.qty} onChange={e=>setProdInput({...prodInput, qty: e.target.value})}/>
                                    <button className="bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition transform hover:scale-[1.05]" onClick={executeProduction}>بدء التصنيع</button>
                                </div>
                            </div>
                            
                            <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-yellow-500">
                                <h4 className="font-bold mb-4 text-yellow-800">إضافة وصفة (BOM)</h4>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    <select className="p-3 border rounded-lg focus:ring-yellow-500" value={newBomInput.finishedId} onChange={e=>setNewBomInput({...newBomInput, finishedId: e.target.value})}><option value="">* منتج نهائي</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
                                    <select className="p-3 border rounded-lg focus:ring-yellow-500" value={newBomInput.componentId} onChange={e=>setNewBomInput({...newBomInput, componentId: e.target.value})}><option value="">* مكون خام</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
                                    <input type="number" className="p-3 border rounded-lg focus:ring-yellow-500" placeholder="* الكمية المطلوبة" value={newBomInput.qty} onChange={e=>setNewBomInput({...newBomInput, qty: e.target.value})}/>
                                    <button className="bg-yellow-600 text-white rounded-lg font-bold hover:bg-yellow-700 transition transform hover:scale-[1.05]" onClick={addBom}>إضافة وصفة</button>
                                </div>
                            </div>
                            
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>المنتج النهائي</th><th>المكون الخام</th><th>الكمية المطلوبة</th><th>تعديل/حذف</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{bomList.map(b=><tr key={b.id} className="hover:bg-gray-50 transition">
                                        <td>{b.finishedProductName}</td>
                                        <td>{b.componentName}</td>
                                        <td>{b.qtyNeeded}</td>
                                        <td><button className="text-red-600 hover:text-red-800 transition" onClick={()=>deleteBom(b)}>مسح</button></td>
                                    </tr>)}</tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Assets */}
                    {activeSection === 'assets' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">🏗️ الأصول والصيانة</h3>
                            <div className="bg-gray-100 p-6 rounded-xl shadow-lg border-l-4 border-blue-500">
                                <h4 className="font-bold mb-4 text-blue-800">إضافة أصل جديد</h4>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                    <input className="p-3 border rounded-lg focus:ring-blue-500" placeholder="اسم الأصل" value={assetInput.name} onChange={e=>setAssetInput({...assetInput, name: e.target.value})}/>
                                    <select className="p-3 border rounded-lg focus:ring-blue-500" value={assetInput.type} onChange={e=>setAssetInput({...assetInput, type: e.target.value})}><option value="">نوع الأصل</option><option value="eq">معدات</option><option value="car">مركبات</option></select>
                                    <input type="date" className="p-3 border rounded-lg focus:ring-blue-500" value={assetInput.purchaseDate} onChange={e=>setAssetInput({...assetInput, purchaseDate: e.target.value})}/>
                                    <button className="bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition transform hover:scale-[1.05]" onClick={addAsset}>إضافة</button>
                                </div>
                            </div>
                            <div className="bg-red-50 p-6 rounded-xl shadow-lg border-l-4 border-red-500">
                                <h4 className="font-bold mb-4 text-red-800">صيانة الأصول</h4>
                                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                                    <select className="p-3 border rounded-lg col-span-2 lg:col-span-1 focus:ring-red-500" value={maintenanceInput.assetId} onChange={e=>setMaintenanceInput({...maintenanceInput, assetId: e.target.value})}><option value="">* اختر الأصل</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
                                    <input type="number" className="p-3 border rounded-lg focus:ring-red-500" placeholder="* تكلفة الصيانة" value={maintenanceInput.cost} onChange={e=>setMaintenanceInput({...maintenanceInput, cost: e.target.value})}/>
                                    <select className="p-3 border rounded-lg focus:ring-red-500" value={maintenanceInput.type} onChange={e=>setMaintenanceInput({...maintenanceInput, type: e.target.value})}><option value="parts">قطع غيار (تعتبر شراء)</option><option value="labor">مصنعية (تعتبر مصروف)</option></select>
                                    <input className="p-3 border rounded-lg focus:ring-red-500" placeholder="وصف عملية الصيانة" value={maintenanceInput.description} onChange={e=>setMaintenanceInput({...maintenanceInput, description: e.target.value})}/>
                                    <button className="bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition transform hover:scale-[1.05]" onClick={addMaintenance}>تسجيل الصيانة</button>
                                </div>
                            </div>
                            
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>الاسم</th><th>النوع</th><th>تاريخ الشراء</th><th>الحالة</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{assets.map(a=><tr key={a.id} className="hover:bg-gray-50 transition"><td>{a.name}</td><td>{a.type}</td><td>{a.purchaseDate}</td><td className={`font-bold ${a.status === 'good' ? 'text-green-600' : 'text-red-600'}`}>{a.status}</td></tr>)}</tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Store */}
                    {activeSection === 'store' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">📦 المخزون</h3>
                            <div className="bg-gray-100 p-6 rounded-xl shadow-lg border-l-4 border-green-500">
                                <h4 className="font-bold mb-4 text-green-800">إضافة / تحديث صنف</h4>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                    <input className="p-3 border rounded-lg focus:ring-green-500" placeholder="اسم الصنف" value={newProdInput.name} onChange={e=>setNewProdInput({...newProdInput, name: e.target.value})}/>
                                    <input type="number" className="p-3 border rounded-lg focus:ring-green-500" placeholder="سعر البيع" value={newProdInput.price} onChange={e=>setNewProdInput({...newProdInput, price: e.target.value})}/>
                                    <input type="number" className="p-3 border rounded-lg focus:ring-green-500" placeholder="كمية أولية (أو إضافة)" value={newProdInput.stock} onChange={e=>setNewProdInput({...newProdInput, stock: e.target.value})}/>
                                    <button className="bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 transition transform hover:scale-[1.05]" onClick={addNewProduct}>حفظ/تحديث</button>
                                </div>
                            </div>
                            
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>الاسم</th><th>الرصيد</th><th>سعر البيع</th><th>إجراء</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{products.map(p=><tr key={p.id} className="hover:bg-gray-50 transition">
                                        {editingProdId===p.id ? 
                                            <>
                                                <td><input value={editingProdName} onChange={e=>setNewProdName(e.target.value)} className="border p-2 rounded w-full"/></td>
                                                <td><input value={editingProdStock} onChange={e=>setEditingProdStock(e.target.value)} className="border p-2 rounded w-20"/></td>
                                                <td><input value={editingProdPrice} onChange={e=>setEditingProdPrice(e.target.value)} className="border p-2 rounded w-20"/></td>
                                                <td><button className="bg-blue-500 text-white px-3 py-1 rounded-lg hover:bg-blue-600 transition" onClick={updateProductData}>حفظ</button><button className="text-gray-600 ml-2 hover:text-gray-800 transition" onClick={()=>setEditingProdId(null)}>إلغاء</button></td>
                                            </> 
                                            : 
                                            <>
                                                <td className="font-semibold">{p.name}</td>
                                                <td className={`font-bold ${p.stock < 5 ? 'text-red-600' : 'text-green-600'}`}>{p.stock}</td>
                                                <td>{p.price}</td>
                                                <td>
                                                    <button className="text-blue-600 hover:text-blue-800 transition" onClick={()=>{setEditingProdId(p.id); setNewProdName(p.name); setEditingProdStock(p.stock); setEditingProdPrice(p.price);}}>تعديل</button>
                                                    <button className="text-red-600 mr-2 hover:text-red-800 transition" onClick={()=>deleteProduct(p)}>X</button>
                                                </td>
                                            </>
                                        }
                                    </tr>)}</tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Treasury */}
                    {activeSection === 'treasury' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">💰 الخزينة والمصروفات</h3>
                            <div className="bg-red-50 p-6 rounded-xl shadow-lg border-l-4 border-red-500">
                                <h4 className="font-bold mb-4 text-red-800">تسجيل مصروف جديد</h4>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                    <input className="p-3 border rounded-lg focus:ring-red-500" placeholder="بند المصروف (الوصف)" value={expenseInput.title} onChange={e=>setExpenseInput({...expenseInput, title: e.target.value})}/>
                                    <input type="number" className="p-3 border rounded-lg focus:ring-red-500" placeholder="قيمة المصروف" value={expenseInput.amount} onChange={e=>setExpenseInput({...expenseInput, amount: e.target.value})}/>
                                    <input type="date" className="p-3 border rounded-lg focus:ring-red-500" value={expenseInput.date} onChange={e=>setExpenseInput({...expenseInput, date: e.target.value})}/>
                                    <button className="bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition transform hover:scale-[1.05]" onClick={saveExpense}>تسجيل المصروف</button>
                                </div>
                            </div>
                            
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <h4 className="font-bold mb-2 border-b pb-1">سجل الحركات المالية</h4>
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>تاريخ</th><th>نوع</th><th>مبلغ</th><th>سبب الحركة</th><th>حذف</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{transactions.map(t=><tr key={t.id} className="hover:bg-gray-50 transition">
                                        <td className="p-3">{t.date}</td>
                                        <td className={`font-bold ${t.type === 'in' ? 'text-green-600' : 'text-red-600'}`}>{t.type === 'in' ? 'وارد' : 'صادر'}</td>
                                        <td className="font-bold">{t.amount}</td>
                                        <td>{t.reason}</td>
                                        <td><button className="text-red-600 hover:text-red-800 transition" onClick={()=>deleteTransaction(t.id)}>X</button></td>
                                    </tr>)}</tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* HR */}
                    {activeSection === 'hr' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">👔 إدارة الموظفين</h3>
                            <div className="bg-green-50 p-6 rounded-xl shadow-lg border-l-4 border-green-500">
                                <h4 className="font-bold mb-4 text-green-800">تعيين موظف جديد</h4>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                    <input className="p-3 border rounded-lg focus:ring-green-500" placeholder="اسم الموظف" value={empInput.name} onChange={e=>setEmpInput({...empInput, name: e.target.value})}/>
                                    <input className="p-3 border rounded-lg focus:ring-green-500" placeholder="الوظيفة/المنصب" value={empInput.job} onChange={e=>setEmpInput({...empInput, job: e.target.value})}/>
                                    <input type="number" className="p-3 border rounded-lg focus:ring-green-500" placeholder="الراتب الشهري" value={empInput.salary} onChange={e=>setEmpInput({...empInput, salary: e.target.value})}/>
                                    <button className="bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition transform hover:scale-[1.05]" onClick={addEmployee}>إضافة موظف</button>
                                </div>
                            </div>
                            
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <h4 className="font-bold mb-2 border-b pb-1">قائمة الموظفين</h4>
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>اسم</th><th>وظيفة</th><th>راتب</th><th>إجراء</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{employees.map(e=><tr key={e.id} className="hover:bg-gray-50 transition">
                                        {editingEmpId===e.id ? 
                                            <>
                                                <td><input value={editingEmpName} onChange={e=>setNewDisplayName(e.target.value)} className="border p-2 rounded w-full"/></td>
                                                <td><input value={editingEmpJob} onChange={e=>setEditingEmpJob(e.target.value)} className="border p-2 rounded w-full"/></td>
                                                <td><input value={editingSalary} onChange={e=>setEditingSalary(e.target.value)} className="border p-2 rounded w-20"/></td>
                                                <td><button className="bg-blue-500 text-white px-3 py-1 rounded-lg hover:bg-blue-600 transition" onClick={updateEmployeeData}>حفظ</button><button className="text-gray-600 ml-2 hover:text-gray-800 transition" onClick={()=>setEditingEmpId(null)}>إلغاء</button></td>
                                            </> 
                                            : 
                                            <>
                                                <td className="font-semibold">{e.name}</td>
                                                <td>{e.job}</td>
                                                <td className="font-bold text-green-700">{e.salary}</td>
                                                <td>
                                                    <button className="text-blue-600 hover:text-blue-800 transition" onClick={()=>paySalary(e)}>صرف راتب</button>
                                                    <button className="mr-2 text-yellow-600 hover:text-yellow-800 transition" onClick={()=>{setEditingEmpId(e.id); setNewDisplayName(e.name); setEditingEmpJob(e.job); setEditingSalary(e.salary);}}>تعديل</button>
                                                    <button className="text-red-600 mr-2 hover:text-red-800 transition" onClick={()=>deleteEmployee(e)}>X</button>
                                                </td>
                                            </>
                                        }
                                    </tr>)}</tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Debts */}
                    {activeSection === 'debts' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">📉 الديون والمستحقات</h3>
                            
                            {/* 🌟 واجهة تحصيل العملاء (وارد) */}
                            <div className="bg-green-50 p-6 rounded-xl shadow-lg border-l-4 border-green-600">
                                <h4 className="font-bold mb-4 text-green-800 border-b pb-2">تحصيل مديونيات العملاء</h4>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <select 
                                        value={customerCollection.customerId} 
                                        onChange={e => setCustomerCollection({ ...customerCollection, customerId: e.target.value })} 
                                        className="p-3 border rounded-lg focus:ring-green-500"
                                    >
                                        <option value="">* اختر العميل</option>
                                        {customers.filter(c => invoices.some(i => i.customerId === c.id && i.remaining > 0)).map(c => (
                                            <option key={c.id} value={c.id}>{c.name}</option>
                                        ))}
                                    </select>
                                    <input 
                                        type="number" 
                                        placeholder="* قيمة المبلغ المحصل" 
                                        value={customerCollection.amount} 
                                        onChange={e => setCustomerCollection({ ...customerCollection, amount: e.target.value })} 
                                        className="p-3 border rounded-lg focus:ring-green-500"
                                    />
                                    <button 
                                        className="bg-green-600 text-white rounded-lg p-3 font-bold hover:bg-green-700 transition transform hover:scale-[1.03]" 
                                        onClick={collectCustomerDebt}
                                    >
                                        تسجيل التحصيل (وارد الخزينة)
                                    </button>
                                </div>
                            </div>

                            {/* 🌟 واجهة سداد مستحقات الموردين (صادر) */}
                            <div className="bg-yellow-50 p-6 rounded-xl shadow-lg border-l-4 border-yellow-600">
                                <h4 className="font-bold mb-4 text-yellow-800 border-b pb-2">سداد مستحقات الموردين</h4>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <select 
                                        value={supplierPayment.supplierId} 
                                        onChange={e => setSupplierPayment({ ...supplierPayment, supplierId: e.target.value })} 
                                        className="p-3 border rounded-lg focus:ring-yellow-500"
                                    >
                                        <option value="">* اختر المورد</option>
                                        {suppliers.filter(s => purchases.some(p => p.supplierId === s.id && p.remaining > 0)).map(s => (
                                            <option key={s.id} value={s.id}>{s.name}</option>
                                        ))}
                                    </select>
                                    <input 
                                        type="number" 
                                        placeholder="* قيمة الدفعة المسددة" 
                                        value={supplierPayment.amount} 
                                        onChange={e => setSupplierPayment({ ...supplierPayment, amount: e.target.value })} 
                                        className="p-3 border rounded-lg focus:ring-yellow-500"
                                    />
                                    <button 
                                        className="bg-red-600 text-white rounded-lg p-3 font-bold hover:bg-red-700 transition transform hover:scale-[1.03]" 
                                        onClick={paySupplierDebt}
                                    >
                                        سداد الدفعة (صادر من الخزينة)
                                    </button>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="bg-white p-6 rounded-xl shadow-lg border-r-4 border-red-500">
                                    <h4 className="font-bold text-red-800 border-b pb-1 mb-2">مديونيات عملاء (مدين)</h4>
                                    <div className="bg-red-50 p-3 rounded-lg text-center font-bold text-lg mb-3">الإجمالي: {invoices.filter(i=>i.remaining>0).reduce((sum, i) => sum + i.remaining, 0).toFixed(2)}</div>
                                    <div className="overflow-x-auto"><table className="min-w-full"><thead><tr className="bg-gray-100"><th>عميل</th><th>متبقي</th></tr></thead><tbody>{invoices.filter(i=>i.remaining>0).map(i=><tr key={i.id} className="border-b text-center hover:bg-red-50 transition"><td>{i.customer}</td><td className="text-red-600 font-bold">{i.remaining.toFixed(2)}</td></tr>)}</tbody></table></div>
                                </div>
                                <div className="bg-white p-6 rounded-xl shadow-lg border-r-4 border-green-500">
                                    <h4 className="font-bold text-green-800 border-b pb-1 mb-2">مستحقات موردين (دائن)</h4>
                                    <div className="bg-green-50 p-3 rounded-lg text-center font-bold text-lg mb-3">الإجمالي: {purchases.filter(p=>p.remaining>0).reduce((sum, p) => sum + p.remaining, 0).toFixed(2)}</div>
                                    <div className="overflow-x-auto"><table className="min-w-full"><thead><tr className="bg-gray-100"><th>مورد</th><th>متبقي</th></tr></thead><tbody>{purchases.filter(p=>p.remaining>0).map(p=><tr key={p.id} className="border-b text-center hover:bg-green-50 transition"><td>{p.supplier}</td><td className="text-green-600 font-bold">{p.remaining.toFixed(2)}</td></tr>)}</tbody></table></div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Contacts */}
                    {activeSection === 'contacts' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">📞 جهات الاتصال (عملاء وموردين)</h3>
                            <div className="bg-gray-100 p-6 rounded-xl shadow-lg border-l-4 border-blue-500">
                                <h4 className="font-bold mb-4 text-blue-800">إضافة جهة اتصال</h4>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                    <input className="p-3 border rounded-lg focus:ring-blue-500" placeholder="اسم جهة الاتصال" value={contactInput.name} onChange={e=>setContactInput({...contactInput, name: e.target.value})}/>
                                    <input className="p-3 border rounded-lg focus:ring-blue-500" placeholder="هاتف" value={contactInput.phone} onChange={e=>setContactInput({...contactInput, phone: e.target.value})}/>
                                    <select className="p-3 border rounded-lg focus:ring-blue-500" value={contactInput.type} onChange={e=>setContactInput({...contactInput, type: e.target.value})}><option value="customer">عميل</option><option value="supplier">مورد</option></select>
                                    <button className="bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 transition transform hover:scale-[1.05]" onClick={addNewContact}>إضافة</button>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-blue-500">
                                    <h4 className="font-bold text-blue-800 mb-4 border-b pb-1">قائمة العملاء</h4>
                                    <div className="overflow-x-auto"><table className="min-w-full"><tbody>{customers.map(c=><tr key={c.id} className="border-b text-center hover:bg-blue-50 transition">
                                        <td className="p-2">{c.name}</td>
                                        <td>{c.phone}</td>
                                        <td className='text-xs md:text-sm'>
                                            <button className="text-yellow-600 hover:text-yellow-800 transition" onClick={()=>{setEditingContactId(c.id); setEditingContactData(c);}}>تعديل</button> 
                                            <button className="text-blue-600 ml-2 hover:text-blue-800 transition" onClick={()=>generateAccountStatement(c.id, c.name, 'customer')}>كشف حساب</button> 
                                            <button onClick={()=>deleteContact(c)} className="text-red-600 ml-2 hover:text-red-800 transition">X</button>
                                        </td>
                                    </tr>)}</tbody></table></div>
                                </div>
                                <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-yellow-500">
                                    <h4 className="font-bold text-yellow-800 mb-4 border-b pb-1">قائمة الموردين</h4>
                                    <div className="overflow-x-auto"><table className="min-w-full"><tbody>{suppliers.map(s=><tr key={s.id} className="border-b text-center hover:bg-yellow-50 transition">
                                        <td className="p-2">{s.name}</td>
                                        <td>{s.phone}</td>
                                        <td className='text-xs md:text-sm'>
                                            <button className="text-yellow-600 hover:text-yellow-800 transition" onClick={()=>{setEditingContactId(s.id); setEditingContactData(s);}}>تعديل</button> 
                                            <button className="text-blue-600 ml-2 hover:text-blue-800 transition" onClick={()=>generateAccountStatement(s.id, s.name, 'supplier')}>كشف حساب</button> 
                                            <button onClick={()=>deleteContact(s)} className="text-red-600 ml-2 hover:text-red-800 transition">X</button>
                                        </td>
                                    </tr>)}</tbody></table></div>
                                </div>
                            </div>
                            
                            {/* Editing Contact Modal (Inline for simplicity) */}
                            {editingContactId && (
                                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900 bg-opacity-50">
                                    <div className="p-8 bg-white rounded-xl shadow-2xl max-w-lg w-full animate-zoom-in">
                                        <h4 className="text-xl font-bold mb-4 border-b pb-2">تعديل بيانات جهة الاتصال</h4>
                                        <div className="space-y-3">
                                            <input type="text" className="w-full p-3 border rounded-lg" value={editingContactData.name || ''} onChange={e => setEditingContactData({...editingContactData, name: e.target.value})} placeholder="الاسم" />
                                            <input type="text" className="w-full p-3 border rounded-lg" value={editingContactData.phone || ''} onChange={e => setEditingContactData({...editingContactData, phone: e.target.value})} placeholder="الهاتف" />
                                            <select className="w-full p-3 border rounded-lg" value={editingContactData.type || 'customer'} onChange={e => setEditingContactData({...editingContactData, type: e.target.value})}><option value="customer">عميل</option><option value="supplier">مورد</option></select>
                                        </div>
                                        <div className="flex justify-end space-x-3 space-x-reverse mt-6">
                                            <button className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold transition" onClick={updateContact}>حفظ التعديلات</button>
                                            <button className="px-5 py-2 bg-gray-300 rounded-lg hover:bg-gray-400 font-semibold transition" onClick={() => setEditingContactId(null)}>إلغاء</button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Account Statement */}
                    {activeSection === 'account_statement' && accountStatement && (
                        <div className="space-y-6 animate-fade-in-up">
                            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-lg border-b-4 border-blue-500">
                                <h3 className="text-xl md:text-3xl font-bold text-blue-800">كشف حساب: {accountStatement.name}</h3>
                                <button className="bg-blue-500 text-white px-5 py-2 rounded-lg hover:bg-blue-600 font-semibold transition" onClick={()=>window.print()}>طباعة الكشف</button>
                            </div>
                            <div className="bg-white p-4 rounded-xl shadow-lg overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead><tr className="bg-gray-100 text-gray-600 text-sm font-semibold"><th>تاريخ</th><th>وصف الحركة</th><th>مدين</th><th>دائن</th><th>الرصيد الجاري</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 text-center">{accountStatement.statement.map((t,i)=><tr key={i} className={`hover:bg-gray-50 transition ${t.type === 'invoice' || t.type === 'purchase_invoice' ? 'bg-gray-50' : ''}`}>
                                        <td className="p-3">{t.date}</td>
                                        <td className="text-right">{t.description}</td>
                                        <td className="font-bold text-red-600">{t.debit}</td>
                                        <td className="font-bold text-green-600">{t.credit}</td>
                                        <td className={`font-extrabold ${t.runningBalance >= 0 ? 'text-blue-800' : 'text-red-800'}`}>{t.runningBalance.toFixed(2)} ({t.balanceType})</td>
                                    </tr>)}</tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Settings (User Management) */}
                    {activeSection === 'settings' && (
                        <div className="space-y-6 animate-fade-in-up">
                            <h3 className="text-3xl font-bold border-b pb-2">🔒 إدارة النظام والمستخدمين</h3>
                            
                            {currentUserRole === 'admin' ? (
                                /* حالة المدير (كل الصلاحيات) */
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    
                                    <div className="bg-green-50 p-6 rounded-xl shadow-lg border-l-4 border-green-500">
                                        <h4 className="font-bold text-green-800 mb-4 border-b pb-2">إضافة مستخدم جديد</h4>
                                        <div className="space-y-3">
                                            <input className="w-full p-3 border rounded-lg focus:ring-green-500" placeholder="الاسم الظاهر" value={createDisplayName} onChange={e=>setCreateDisplayName(e.target.value)}/>
                                            <input className="w-full p-3 border rounded-lg focus:ring-green-500" placeholder="اسم المستخدم (للدخول)" value={createUsername} onChange={e=>setCreateUsername(e.target.value)}/>
                                            <input className="w-full p-3 border rounded-lg focus:ring-green-500" type="password" placeholder="كلمة المرور" value={createPassword} onChange={e=>setCreatePassword(e.target.value)}/>
                                            <select className="w-full p-3 border rounded-lg focus:ring-green-500" value={createRole} onChange={e=>setCreateRole(e.target.value)}><option value="user">مستخدم عادي</option><option value="admin">مدير النظام</option></select>
                                            <button className="w-full bg-green-600 text-white rounded-lg p-3 font-semibold hover:bg-green-700 transition shadow-md" onClick={createNewSystemUser}>إنشاء المستخدم</button>
                                        </div>
                                    </div>
                                    
                                    <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-blue-500">
                                        <h4 className="font-bold text-blue-800 mb-4 border-b pb-2">تعديل مستخدم موجود (الكل)</h4>
                                        <select className="w-full p-3 border rounded-lg mb-4 focus:ring-blue-500" onChange={e=>handleSelectUserToEdit(e.target.value)} value={editingUser?.id || ""}>
                                            <option value="">اختر مستخدم للتعديل</option>{usersList.map(u=><option key={u.id} value={u.id}>{u.displayName} ({u.role})</option>)}
                                        </select>
                                        {editingUser && <div className="space-y-3">
                                            <input className="w-full p-3 border rounded-lg" value={newDisplayName} onChange={e=>setNewDisplayName(e.target.value)} placeholder="الاسم الظاهر"/>
                                            <input className="w-full p-3 border rounded-lg" value={newUsernameInput} onChange={e=>setNewUsernameInput(e.target.value)} placeholder="اسم المستخدم"/>
                                            <input className="w-full p-3 border rounded-lg" type="password" placeholder="كلمة مرور جديدة (اترك فارغاً لعدم التغيير)" value={newUserPassword} onChange={e=>setNewUserPassword(e.target.value)}/>
                                            <div className="flex space-x-3 space-x-reverse">
                                                <button className="flex-1 bg-blue-600 text-white rounded-lg p-3 font-semibold hover:bg-blue-700 transition" onClick={saveUserChanges}>حفظ التعديلات</button>
                                                <button className="px-4 bg-red-600 text-white rounded-lg p-3 font-semibold hover:bg-red-700 transition" onClick={deleteSystemUser}>حذف</button>
                                            </div>
                                        </div>}
                                    </div>
                                    
                                    <div className="col-span-full bg-white p-6 rounded-xl shadow-lg">
                                        <h4 className="font-bold mb-3 border-b pb-2">قائمة جميع المستخدمين</h4>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {usersList.map(u=><div key={u.id} className={`p-3 border rounded-lg shadow-sm flex flex-col justify-between ${u.role === 'admin' ? 'bg-yellow-50 border-yellow-300' : 'bg-gray-50'}`}>
                                                <span className="font-bold text-gray-800">{u.displayName}</span>
                                                <span className="text-sm text-gray-600 mt-1">{u.username} (<span className="text-xs font-semibold">{u.role === 'admin' ? 'مدير' : 'مستخدم'}</span>)</span>
                                            </div>)}
                                        </div>
                                    </div>
                                </div>
                                
                            ) : (
                                
                                /* حالة المستخدم العادي (تعديل الحساب الذاتي فقط) */
                                <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-blue-500 max-w-lg mx-auto">
                                    <h4 className="text-xl font-bold text-blue-800 mb-4 border-b pb-2">تعديل بيانات حسابك الشخصي</h4>
                                    
                                    {editingUser && (editingUser.displayName === currentUserName) ? (
                                        <div className="space-y-3">
                                            <p className="p-3 bg-gray-100 rounded-lg text-sm font-semibold">أنت تقوم بتعديل بيانات المستخدم: **{editingUser.displayName}**</p>
                                            <input className="w-full p-3 border rounded-lg focus:ring-blue-500" value={newDisplayName} onChange={e=>setNewDisplayName(e.target.value)} placeholder="الاسم الظاهر"/>
                                            <input className="w-full p-3 border rounded-lg focus:ring-blue-500" value={newUsernameInput} onChange={e=>setNewUsernameInput(e.target.value)} placeholder="اسم المستخدم"/>
                                            <input className="w-full p-3 border rounded-lg focus:ring-blue-500" type="password" placeholder="كلمة مرور جديدة (اترك فارغاً لعدم التغيير)" value={newUserPassword} onChange={e=>setNewUserPassword(e.target.value)}/>
                                            <button className="w-full bg-blue-600 text-white rounded-lg p-3 font-semibold hover:bg-blue-700 transition transform hover:scale-[1.01]" onClick={saveUserChanges}>حفظ التعديلات</button>
                                        </div>
                                    ) : (
                                        <div className="p-4 bg-red-100 text-red-700 text-center font-bold rounded-xl shadow-md">جاري تحميل بيانات حسابك.</div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>
                
                {/* 3. Main Footer (Rights) */}
                <div className="bg-gray-200 p-3 text-center text-xs text-gray-600 border-t font-semibold no-print">
                    <p>حقوق الملكية محفوظة © {new Date().getFullYear()} لنظام **{COMPANY_DATA.appName}**</p>
                    <p>تصميم وتطوير: {COMPANY_DATA.developerName} ({COMPANY_DATA.developerPhone})</p>
                </div>
            </div>
        </div>
    );
};

export default App;
