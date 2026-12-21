"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Globe } from "lucide-react";

export type Locale = "en" | "fr";

const STORAGE_KEY = "elation_pos_locale";

const en = {
  // Common & Roles
  "role.ownerMode": "OWNER MODE",
  "role.employeeMode": "EMPLOYEE MODE",
  "common.loading": "Loading ELATION POS...",
  "common.close": "Close",
  "common.clear": "Clear",
  "common.remove": "Remove",
  "common.delete": "Delete",
  "common.restore": "Restore",
  "common.archive": "Archive",
  "common.archived": "Archived",
  "common.search": "SEARCH",
  "common.scan": "Scan",
  "common.size": "Size",
  "common.qty": "Qty",
  "common.price": "Price",
  "common.total": "Total",
  "common.subtotal": "Subtotal",
  "common.discount": "Discount",
  "common.promo": "Promo",
  "common.tax": "Tax",
  "common.amount": "Amount",
  "common.item": "Item",
  "common.product": "Product",
  "common.action": "Action",
  "common.actions": "Actions",
  "common.dateAndTime": "Date & Time",
  "common.client": "Client",
  "common.servedBy": "Served by",
  "common.out": "Out",
  "common.units": "units",
  "common.belowMin": "Below Min",

  // Auth Screen
  "auth.subtitleLogin": "Sign in with your email and password",
  "auth.subtitleSetup": "First-time setup: Create your Owner account",
  "auth.welcomeTitle": "Welcome to ELATION POS",
  "auth.welcomeDesc":
    "This first account becomes the Shop Owner with full access to inventory, confidential pricing, staff accounts, and profit reports.",
  "auth.ownerNameLabel": "Owner Full Name",
  "auth.ownerNamePlaceholder": "e.g., Marie Dupont",
  "auth.emailLabel": "Email",
  "auth.emailPlaceholder": "name@shop.com",
  "auth.passwordLabel": "Password",
  "auth.showPassword": "Show password",
  "auth.hidePassword": "Hide password",
  "auth.signIn": "Sign In",
  "auth.signingIn": "Signing in...",
  "auth.createOwner": "Create Owner Account",
  "auth.creatingAccount": "Creating account...",
  "auth.employeeHint": "Employee accounts are created by the Shop Owner inside",
  "auth.setupWord": "Setup",
  "auth.signInFailed": "Sign in failed.",
  "auth.networkError": "Network error. Please try again.",

  // Navigation & Titles
  "nav.reporting": "Reporting",
  "nav.catalog": "Catalog",
  "nav.inventory": "Inventory",
  "nav.customers": "Customers",
  "nav.setup": "Setup",
  "nav.posInventory": "POS & Inventory",
  "nav.signOut": "Sign Out",
  "nav.signingOut": "Signing Out...",
  "title.reporting": "Reporting",
  "title.catalog": "Clothing Counter",
  "title.inventory": "Inventory",
  "title.customers": "Customers",
  "title.setup": "Shop Setup",

  // Catalog / POS Counter
  "catalog.title": "Clothing Counter",
  "catalog.availableSingular": "article available",
  "catalog.availablePlural": "articles available",
  "catalog.searchPlaceholder": "Enter name, size, or barcode...",
  "catalog.emptyTitle": "Your Clothing Counter is ready",
  "catalog.emptyOwnerDesc":
    "Register your first clothing or accessory item in Inventory to start selling, scanning barcodes, and printing receipts.",
  "catalog.emptyEmployeeDesc":
    "Ask the Shop Owner to register products in Inventory. Once added, you can search or scan barcodes to build receipts here.",
  "catalog.step1Title": "1. Add Products",
  "catalog.step1Desc": "Snap photos & set 3-tier pricing in Inventory.",
  "catalog.step2Title": "2. Scan or Tap",
  "catalog.step2Desc": "Tap any product or scan its SHP barcode.",
  "catalog.step3Title": "3. Checkout",
  "catalog.step3Desc": "Enter client name, adjust price & print receipt.",
  "catalog.goToInventory": "Go to Inventory",
  "catalog.noMatch": "No products match",

  // Cart & Receipt Rail
  "cart.currentReceipt": "Current Receipt",
  "cart.retrieve": "RETRIEVE",
  "cart.parkSale": "PARK SALE",
  "cart.parking": "PARKING...",
  "cart.clear": "CLEAR",
  "cart.addCustomerPlaceholder": "ADD CUSTOMER (Client Name)",
  "cart.emptyLine1": "Cart is empty.",
  "cart.emptyLine2": "Click an article or scan a barcode to begin.",
  "cart.editablePriceTitle": "Editable sold price",
  "cart.processing": "PROCESSING...",
  "cart.pay": "PAY",
  "cart.itemSingular": "ITEM",
  "cart.itemPlural": "ITEMS",
  "cart.viewReceipt": "VIEW RECEIPT",

  // Inventory View
  "inv.title": "Inventory Management",
  "inv.subtitle":
    "Register clothing & accessories via camera. Unique Code128 barcodes are generated automatically.",
  "inv.formTitle": "Register New Article",
  "inv.photoLabel": "Product Photo",
  "inv.tapCamera": "Use Camera",
  "inv.orUpload": "Choose from Device",
  "inv.removePhoto": "Remove photo",
  "inv.articleName": "Article Name *",
  "inv.articlePlaceholder": "e.g., Linen Button Shirt",
  "inv.category": "Category",
  "inv.sizeLabel": "Size *",
  "inv.sizePlaceholder": "XS, S, M, L, XL, One Size",
  "inv.stockQty": "Stock Quantity *",
  "inv.originalPrice": "Original Price (Cost - Owner Only) *",
  "inv.minimumPrice": "Minimum Price (Floor - Owner Only) *",
  "inv.taxedPrice": "Taxed Price (POS Display) *",
  "inv.description": "Description",
  "inv.descriptionPlaceholder": "Color, material, notes...",
  "inv.confidentialNote":
    "Original & Minimum prices are encrypted to Owner-only views and hidden from employees.",
  "inv.registering": "Registering...",
  "inv.registerBtn": "Register Article & Generate Barcode",
  "inv.emptyTitle": "Your inventory is empty",
  "inv.emptyDesc":
    "Use the form above to snap a photo with your camera, set three-tier pricing, and generate a printable SHP-XXXXXX hang-tag barcode.",
  "inv.colArticle": "Article",
  "inv.colBarcode": "Barcode (Code128)",
  "inv.colSizeStock": "Size / Stock",
  "inv.colOriginal": "Original (Cost)",
  "inv.colMin": "Min (Floor)",
  "inv.colTaxed": "Taxed (POS)",
  "inv.stockPrefix": "Stock",
  "inv.addOneUnit": "Add 1 unit",
  "inv.printTag": "Print Barcode Hang-Tag",
  "cat.Clothing": "Clothing",
  "cat.Accessories": "Accessories",
  "cat.Footwear": "Footwear",
  "cat.Outerwear": "Outerwear",
  "cat.Bags": "Bags",
  "cat.Other": "Other",

  // Reporting View
  "rep.title": "Profit & Margin Reporting",
  "rep.subtitle":
    "Calculated from immutable receipt price snapshots against original cost and minimum price.",
  "rep.customPeriod": "Custom Period:",
  "rep.to": "to",
  "rep.calculating": "Calculating financial analytics...",
  "rep.emptyTitle": "No sales data recorded yet",
  "rep.emptyDesc":
    "Once you or your staff complete a checkout in Catalog, monthly and yearly net profit, margin %, and above/below minimum price analytics will appear here automatically.",
  "rep.monthlySummary": "Monthly Summary",
  "rep.yearlyMargin": "Yearly Margin",
  "rep.receiptsWord": "receipt(s)",
  "rep.revenue": "Revenue",
  "rep.netProfit": "Net Profit",
  "rep.profitMargin": "Profit Margin",
  "rep.originalCost": "Original Cost",
  "rep.soldAboveMin": "Sold ≥ Minimum Price",
  "rep.soldBelowMin": "Sold < Minimum Price",
  "rep.profitWord": "profit",
  "rep.customResult": "Custom Period Result",
  "rep.margin": "Margin",
  "rep.byCategory": "By Category",
  "rep.noSalesPeriod": "No sales in selected period.",
  "rep.noProdSalesPeriod": "No product sales in selected period.",
  "rep.salesByProduct": "Sales Volume by Product",
  "rep.unitsCol": "Units",
  "rep.receiptsLog": "Completed Receipts (Traceability Log)",
  "rep.noReceiptsYet": "No receipts recorded yet.",
  "rep.receiptHash": "Receipt #",
  "rep.viewReceipt": "View Receipt",

  // Customers View
  "cust.title": "Customers",
  "cust.subtitle": "Automatically built from names entered on finalized receipts.",
  "cust.emptyTitle": "No customers recorded yet",
  "cust.emptyDesc":
    "Whenever you enter a Client Name in the receipt panel and complete a checkout, that customer's visit history and total spend will appear here automatically.",
  "cust.openCounter": "Open Clothing Counter",
  "cust.colName": "Client Name",
  "cust.colReceipts": "Receipts",
  "cust.colLastPurchase": "Last Purchase",
  "cust.colTotalSpent": "Total Spent",

  // Setup View
  "setup.title": "Shop Setup",
  "setup.subtitle":
    "Configure your shop details, currency symbol, employee accounts, and data storage.",
  "setup.generalTitle": "General Settings",
  "setup.shopName": "Shop Name",
  "setup.currency": "Currency Symbol",
  "setup.taxRate": "Default Tax Label (%)",
  "setup.saveBtn": "Save Settings",
  "setup.savingBtn": "Saving...",
  "setup.resetBtn": "Reset All Data",
  "setup.resettingBtn": "Resetting...",
  "setup.resetConfirm":
    "Reset all shop data, inventory, receipts, and accounts? This cannot be undone.",
  "setup.employeesTitle": "Employee Accounts",
  "setup.employeesDesc":
    "Create login credentials for your staff. They automatically sign in with restricted Employee access.",
  "setup.empNamePlaceholder": "Employee full name",
  "setup.empEmailPlaceholder": "Email address",
  "setup.empPasswordPlaceholder": "Password",
  "setup.createEmpBtn": "+ Create Employee Account",
  "setup.creatingEmpBtn": "Creating Account...",
  "setup.noEmployeesTitle": "No employee accounts yet",
  "setup.noEmployeesDesc":
    "Add staff accounts above. Employees can search, scan, and check out customers without seeing cost or minimum prices.",

  // Modals
  "scan.title": "Scan or Enter Barcode",
  "scan.usbManual": "USB / Manual",
  "scan.camera": "Camera",
  "scan.instructions":
    "Use a USB barcode scanner or type the generated ID (e.g., SHP-XXXXXX) and press Enter to add directly to the receipt.",
  "scan.findAndAdd": "Find & Add",
  "scan.cameraError":
    "Unable to access rear camera. Ensure HTTPS or localhost and grant camera permission, or use manual/USB input.",
  "parked.title": "Parked Sales (Drafts)",
  "parked.empty": "No parked sales found.",
  "rcp.receiptLabel": "Receipt",
  "rcp.thankYou": "Thank you for shopping with us.",
  "rcp.printBtn": "Print Receipt",
  "tag.title": "Hang-Tag Label",
  "tag.printBtn": "Print Label",

  // Toasts
  "toast.signedInAs": "Signed in as",
  "toast.signedOut": "Signed out.",
  "toast.ownerRestricted": "Access restricted to Owner.",
  "toast.outOfStock": "Item is out of stock.",
  "toast.onlyInStock": "Only {count} in stock.",
  "toast.barcodeNotFound": 'Barcode "{code}" not found.',
  "toast.added": "Added",
  "toast.checkoutFailed": "Checkout failed.",
  "toast.receiptCreated": "Receipt #{num} created.",
  "toast.nothingToPark": "Nothing in cart to park.",
  "toast.saleParked": "Sale parked.",
  "toast.saleRestored": "Parked sale restored.",
  "toast.settingsSaved": "Settings saved.",
  "toast.allDataCleared": "All shop data cleared.",
  "toast.empCreated": "Employee account created for",
  "toast.empRemoved": "Employee account removed.",
  "toast.empFailed": "Failed to create employee.",
  "toast.productAdded": "Added",
  "toast.productFailed": "Failed to register article.",
  "toast.stockUpdated": "Updated stock for {name} to {qty}.",
  "toast.productRestored": "{name} restored to catalog.",
  "toast.productArchived": "{name} archived.",
  "toast.productDeleted": "Article removed from inventory.",
} as const;

export type TranslationKey = keyof typeof en;

const fr: Record<TranslationKey, string> = {
  // Common & Roles
  "role.ownerMode": "MODE PROPRIÉTAIRE",
  "role.employeeMode": "MODE EMPLOYÉ",
  "common.loading": "Chargement d'ELATION POS...",
  "common.close": "Fermer",
  "common.clear": "Effacer",
  "common.remove": "Retirer",
  "common.delete": "Supprimer",
  "common.restore": "Restaurer",
  "common.archive": "Archiver",
  "common.archived": "Archivé",
  "common.search": "RECHERCHER",
  "common.scan": "Scanner",
  "common.size": "Taille",
  "common.qty": "Qté",
  "common.price": "Prix",
  "common.total": "Total",
  "common.subtotal": "Sous-total",
  "common.discount": "Remise",
  "common.promo": "Promo",
  "common.tax": "Taxe",
  "common.amount": "Montant",
  "common.item": "Article",
  "common.product": "Produit",
  "common.action": "Action",
  "common.actions": "Actions",
  "common.dateAndTime": "Date et heure",
  "common.client": "Client",
  "common.servedBy": "Servi par",
  "common.out": "Épuisé",
  "common.units": "unités",
  "common.belowMin": "Sous le min.",

  // Auth Screen
  "auth.subtitleLogin": "Connectez-vous avec votre e-mail et mot de passe",
  "auth.subtitleSetup": "Configuration initiale : Créez votre compte Propriétaire",
  "auth.welcomeTitle": "Bienvenue sur ELATION POS",
  "auth.welcomeDesc":
    "Ce premier compte devient le Propriétaire de la boutique avec accès complet à l'inventaire, aux prix confidentiels, aux comptes employés et aux rapports financiers.",
  "auth.ownerNameLabel": "Nom complet du propriétaire",
  "auth.ownerNamePlaceholder": "ex., Marie Dupont",
  "auth.emailLabel": "E-mail",
  "auth.emailPlaceholder": "nom@boutique.com",
  "auth.passwordLabel": "Mot de passe",
  "auth.showPassword": "Afficher le mot de passe",
  "auth.hidePassword": "Masquer le mot de passe",
  "auth.signIn": "Se connecter",
  "auth.signingIn": "Connexion...",
  "auth.createOwner": "Créer le compte Propriétaire",
  "auth.creatingAccount": "Création du compte...",
  "auth.employeeHint":
    "Les comptes employés sont créés par le Propriétaire dans",
  "auth.setupWord": "Configuration",
  "auth.signInFailed": "Échec de la connexion.",
  "auth.networkError": "Erreur réseau. Veuillez réessayer.",

  // Navigation & Titles
  "nav.reporting": "Rapports",
  "nav.catalog": "Catalogue",
  "nav.inventory": "Inventaire",
  "nav.customers": "Clients",
  "nav.setup": "Configuration",
  "nav.posInventory": "Caisse & Stock",
  "nav.signOut": "Déconnexion",
  "nav.signingOut": "Déconnexion...",
  "title.reporting": "Rapports",
  "title.catalog": "Comptoir Vêtements",
  "title.inventory": "Inventaire",
  "title.customers": "Clients",
  "title.setup": "Configuration",

  // Catalog / POS Counter
  "catalog.title": "Comptoir Vêtements",
  "catalog.availableSingular": "article disponible",
  "catalog.availablePlural": "articles disponibles",
  "catalog.searchPlaceholder": "Nom, taille ou code-barres...",
  "catalog.emptyTitle": "Votre comptoir est prêt",
  "catalog.emptyOwnerDesc":
    "Enregistrez votre premier vêtement ou accessoire dans l'Inventaire pour commencer à vendre, scanner des codes-barres et imprimer des reçus.",
  "catalog.emptyEmployeeDesc":
    "Demandez au Propriétaire d'ajouter des articles dans l'Inventaire. Une fois ajoutés, vous pourrez les rechercher ou les scanner ici.",
  "catalog.step1Title": "1. Ajouter des articles",
  "catalog.step1Desc": "Prenez des photos et définissez les 3 prix.",
  "catalog.step2Title": "2. Scanner ou toucher",
  "catalog.step2Desc": "Touchez un article ou scannez son code SHP.",
  "catalog.step3Title": "3. Encaisser",
  "catalog.step3Desc": "Saisissez le client, ajustez le prix et imprimez.",
  "catalog.goToInventory": "Aller à l'Inventaire",
  "catalog.noMatch": "Aucun article ne correspond à",

  // Cart & Receipt Rail
  "cart.currentReceipt": "Reçu en cours",
  "cart.retrieve": "RAPPELER",
  "cart.parkSale": "METTRE EN ATTENTE",
  "cart.parking": "EN COURS...",
  "cart.clear": "VIDER",
  "cart.addCustomerPlaceholder": "AJOUTER UN CLIENT (Nom du client)",
  "cart.emptyLine1": "Le panier est vide.",
  "cart.emptyLine2": "Touchez un article ou scannez un code-barres.",
  "cart.editablePriceTitle": "Prix de vente modifiable",
  "cart.processing": "TRAITEMENT...",
  "cart.pay": "ENCAISSER",
  "cart.itemSingular": "ARTICLE",
  "cart.itemPlural": "ARTICLES",
  "cart.viewReceipt": "VOIR LE REÇU",

  // Inventory View
  "inv.title": "Gestion de l'Inventaire",
  "inv.subtitle":
    "Enregistrez vos vêtements et accessoires par caméra. Des codes-barres Code128 uniques sont générés automatiquement.",
  "inv.formTitle": "Enregistrer un nouvel article",
  "inv.photoLabel": "Photo du produit",
  "inv.tapCamera": "Prendre une photo",
  "inv.orUpload": "Choisir sur l'appareil",
  "inv.removePhoto": "Supprimer la photo",
  "inv.articleName": "Nom de l'article *",
  "inv.articlePlaceholder": "ex., Chemise en lin",
  "inv.category": "Catégorie",
  "inv.sizeLabel": "Taille *",
  "inv.sizePlaceholder": "XS, S, M, L, XL, Taille unique",
  "inv.stockQty": "Quantité en stock *",
  "inv.originalPrice": "Prix d'achat (Coût - Propriétaire) *",
  "inv.minimumPrice": "Prix minimum (Plancher - Propriétaire) *",
  "inv.taxedPrice": "Prix affiché TTC (Caisse) *",
  "inv.description": "Description",
  "inv.descriptionPlaceholder": "Couleur, matière, notes...",
  "inv.confidentialNote":
    "Les prix d'achat et minimum sont réservés au Propriétaire et masqués aux employés.",
  "inv.registering": "Enregistrement...",
  "inv.registerBtn": "Enregistrer & Générer le code-barres",
  "inv.emptyTitle": "Votre inventaire est vide",
  "inv.emptyDesc":
    "Utilisez le formulaire ci-dessus pour prendre une photo, définir les trois niveaux de prix et générer une étiquette SHP-XXXXXX imprimable.",
  "inv.colArticle": "Article",
  "inv.colBarcode": "Code-barres (Code128)",
  "inv.colSizeStock": "Taille / Stock",
  "inv.colOriginal": "Achat (Coût)",
  "inv.colMin": "Min. (Plancher)",
  "inv.colTaxed": "Prix TTC",
  "inv.stockPrefix": "Stock",
  "inv.addOneUnit": "Ajouter 1 unité",
  "inv.printTag": "Imprimer l'étiquette",
  "cat.Clothing": "Vêtements",
  "cat.Accessories": "Accessoires",
  "cat.Footwear": "Chaussures",
  "cat.Outerwear": "Manteaux",
  "cat.Bags": "Sacs",
  "cat.Other": "Autre",

  // Reporting View
  "rep.title": "Rapports Profits & Marges",
  "rep.subtitle":
    "Calculés à partir des instantanés immuables des reçus par rapport au coût d'achat et au prix minimum.",
  "rep.customPeriod": "Période personnalisée :",
  "rep.to": "au",
  "rep.calculating": "Calcul des analyses financières...",
  "rep.emptyTitle": "Aucune vente enregistrée",
  "rep.emptyDesc":
    "Dès qu'une vente est finalisée dans le Catalogue, les bénéfices mensuels et annuels, marges (%) et ventes au-dessus/en dessous du prix minimum s'afficheront ici.",
  "rep.monthlySummary": "Résumé mensuel",
  "rep.yearlyMargin": "Marge annuelle",
  "rep.receiptsWord": "reçu(s)",
  "rep.revenue": "Chiffre d'affaires",
  "rep.netProfit": "Bénéfice net",
  "rep.profitMargin": "Marge bénéficiaire",
  "rep.originalCost": "Coût d'achat",
  "rep.soldAboveMin": "Vendu ≥ Prix minimum",
  "rep.soldBelowMin": "Vendu < Prix minimum",
  "rep.profitWord": "bénéfice",
  "rep.customResult": "Résultat période personnalisée",
  "rep.margin": "Marge",
  "rep.byCategory": "Par catégorie",
  "rep.noSalesPeriod": "Aucune vente sur cette période.",
  "rep.noProdSalesPeriod": "Aucune vente d'article sur cette période.",
  "rep.salesByProduct": "Volume des ventes par article",
  "rep.unitsCol": "Unités",
  "rep.receiptsLog": "Reçus finalisés (Journal de traçabilité)",
  "rep.noReceiptsYet": "Aucun reçu enregistré pour le moment.",
  "rep.receiptHash": "Reçu n°",
  "rep.viewReceipt": "Voir le reçu",

  // Customers View
  "cust.title": "Clients",
  "cust.subtitle":
    "Créés automatiquement à partir des noms saisis sur les reçus finalisés.",
  "cust.emptyTitle": "Aucun client enregistré",
  "cust.emptyDesc":
    "Lorsque vous saisissez un nom de client dans le panneau de reçu et finalisez une vente, son historique et ses dépenses apparaissent ici automatiquement.",
  "cust.openCounter": "Ouvrir le comptoir",
  "cust.colName": "Nom du client",
  "cust.colReceipts": "Reçus",
  "cust.colLastPurchase": "Dernier achat",
  "cust.colTotalSpent": "Total dépensé",

  // Setup View
  "setup.title": "Configuration de la boutique",
  "setup.subtitle":
    "Configurez le nom, la devise, les comptes employés et le stockage.",
  "setup.generalTitle": "Paramètres généraux",
  "setup.shopName": "Nom de la boutique",
  "setup.currency": "Symbole de devise",
  "setup.taxRate": "Taux de taxe par défaut (%)",
  "setup.saveBtn": "Enregistrer",
  "setup.savingBtn": "Enregistrement...",
  "setup.resetBtn": "Réinitialiser tout",
  "setup.resettingBtn": "Réinitialisation...",
  "setup.resetConfirm":
    "Réinitialiser toutes les données, l'inventaire, les reçus et les comptes ? Cette action est irréversible.",
  "setup.employeesTitle": "Comptes Employés",
  "setup.employeesDesc":
    "Créez des identifiants pour votre équipe. Ils se connectent automatiquement avec un accès Employé restreint.",
  "setup.empNamePlaceholder": "Nom complet de l'employé",
  "setup.empEmailPlaceholder": "Adresse e-mail",
  "setup.empPasswordPlaceholder": "Mot de passe",
  "setup.createEmpBtn": "+ Créer un compte Employé",
  "setup.creatingEmpBtn": "Création du compte...",
  "setup.noEmployeesTitle": "Aucun compte employé",
  "setup.noEmployeesDesc":
    "Ajoutez des comptes ci-dessus. Les employés peuvent rechercher, scanner et encaisser sans voir les prix d'achat ni les prix minimum.",

  // Modals
  "scan.title": "Scanner ou saisir un code-barres",
  "scan.usbManual": "USB / Manuel",
  "scan.camera": "Caméra",
  "scan.instructions":
    "Utilisez un lecteur USB ou saisissez l'identifiant (ex. SHP-XXXXXX) et appuyez sur Entrée pour l'ajouter au reçu.",
  "scan.findAndAdd": "Rechercher & Ajouter",
  "scan.cameraError":
    "Impossible d'accéder à la caméra arrière. Vérifiez les permissions ou utilisez la saisie manuelle/USB.",
  "parked.title": "Ventes en attente (Brouillons)",
  "parked.empty": "Aucune vente en attente.",
  "rcp.receiptLabel": "Reçu",
  "rcp.thankYou": "Merci pour votre visite.",
  "rcp.printBtn": "Imprimer le reçu",
  "tag.title": "Étiquette code-barres",
  "tag.printBtn": "Imprimer l'étiquette",

  // Toasts
  "toast.signedInAs": "Connecté en tant que",
  "toast.signedOut": "Déconnecté.",
  "toast.ownerRestricted": "Accès réservé au Propriétaire.",
  "toast.outOfStock": "Article en rupture de stock.",
  "toast.onlyInStock": "Seulement {count} en stock.",
  "toast.barcodeNotFound": 'Code-barres "{code}" introuvable.',
  "toast.added": "Ajouté",
  "toast.checkoutFailed": "Échec de l'encaissement.",
  "toast.receiptCreated": "Reçu #{num} créé.",
  "toast.nothingToPark": "Rien dans le panier à mettre en attente.",
  "toast.saleParked": "Vente mise en attente.",
  "toast.saleRestored": "Vente en attente restaurée.",
  "toast.settingsSaved": "Paramètres enregistrés.",
  "toast.allDataCleared": "Toutes les données ont été effacées.",
  "toast.empCreated": "Compte employé créé pour",
  "toast.empRemoved": "Compte employé supprimé.",
  "toast.empFailed": "Échec de la création de l'employé.",
  "toast.productAdded": "Ajouté",
  "toast.productFailed": "Échec de l'enregistrement de l'article.",
  "toast.stockUpdated": "Stock de {name} mis à jour à {qty}.",
  "toast.productRestored": "{name} restauré dans le catalogue.",
  "toast.productArchived": "{name} archivé.",
  "toast.productDeleted": "Article supprimé de l'inventaire.",
};

const DICTS: Record<Locale, Record<TranslationKey, string>> = { en, fr };

export const MONTHS_BY_LOCALE: Record<Locale, string[]> = {
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
  fr: [
    "Janvier",
    "Février",
    "Mars",
    "Avril",
    "Mai",
    "Juin",
    "Juillet",
    "Août",
    "Septembre",
    "Octobre",
    "Novembre",
    "Décembre",
  ],
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const listeners = new Set<() => void>();

function subscribeLocale(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getClientLocaleSnapshot(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "fr" ? "fr" : "en";
  } catch {
    return "en";
  }
}

function getServerLocaleSnapshot(): Locale {
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(
    subscribeLocale,
    getClientLocaleSnapshot,
    getServerLocaleSnapshot
  );

  const setLocale = useCallback((next: Locale) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = next;
    } catch {
      // Ignore storage access errors
    }
    listeners.forEach((fn) => fn());
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "en" ? "fr" : "en");
  }, [locale, setLocale]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      let text = DICTS[locale][key] ?? DICTS.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replace(`{${k}}`, String(v));
        }
      }
      return text;
    },
    [locale]
  );

  return (
    <I18nContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside I18nProvider.");
  }
  return ctx;
}

export function LanguageSwitcher({
  variant = "dark",
}: {
  variant?: "dark" | "light";
}) {
  const { locale, setLocale } = useI18n();
  const isDark = variant === "dark";

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-lg p-0.5 border text-[11px] font-semibold ${
        isDark
          ? "bg-neutral-900 border-neutral-700 text-neutral-300"
          : "bg-neutral-100 border-neutral-200 text-neutral-600"
      }`}
      role="group"
      aria-label="Language selector"
    >
      <Globe className="w-3.5 h-3.5 ml-1.5 opacity-70" />
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={`px-2 py-1 rounded-md transition ${
          locale === "en"
            ? isDark
              ? "bg-gold-400 text-black"
              : "bg-black text-gold-400"
            : "hover:opacity-80"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale("fr")}
        className={`px-2 py-1 rounded-md transition ${
          locale === "fr"
            ? isDark
              ? "bg-gold-400 text-black"
              : "bg-black text-gold-400"
            : "hover:opacity-80"
        }`}
      >
        FR
      </button>
    </div>
  );
}
