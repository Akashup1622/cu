/**
 * AeroChange - Currency Converter Application Logic
 * Premium Fintech Portfolio Project
 */

// Popular/Common currencies list for immediate startup before API load
const POPULAR_CURRENCIES = [
    { code: "USD", name: "US Dollar" },
    { code: "EUR", name: "Euro" },
    { code: "GBP", name: "British Pound" },
    { code: "INR", name: "Indian Rupee" },
    { code: "JPY", name: "Japanese Yen" },
    { code: "CAD", name: "Canadian Dollar" },
    { code: "AUD", name: "Australian Dollar" },
    { code: "CHF", name: "Swiss Franc" },
    { code: "CNY", name: "Chinese Yuan" },
    { code: "NZD", name: "New Zealand Dollar" },
    { code: "ZAR", name: "South African Rand" },
    { code: "BRL", name: "Brazilian Real" },
    { code: "SGD", name: "Singapore Dollar" },
    { code: "HKD", name: "Hong Kong Dollar" }
];

// Mapping of Currency Code to ISO Country Code (for Flags API)
const CURRENCY_TO_COUNTRY = {
    USD: "US",
    EUR: "EU", // European Union Flag
    GBP: "GB",
    INR: "IN",
    JPY: "JP",
    CAD: "CA",
    AUD: "AU",
    CHF: "CH",
    CNY: "CN",
    NZD: "NZ",
    ZAR: "ZA",
    BRL: "BR",
    SGD: "SG",
    HKD: "HK",
    RUB: "RU",
    KRW: "KR",
    MXN: "MX",
    AED: "AE",
    SAR: "SA",
    TRY: "TR",
    SEK: "SE",
    NOK: "NO",
    DKK: "DK",
    PLN: "PL",
    MYR: "MY",
    IDR: "ID",
    PHP: "PH",
    THB: "TH",
    ILS: "IL",
    PKR: "PK",
    EGP: "EG",
    TWD: "TW",
    ARS: "AR",
    CLP: "CL",
    COP: "CO",
    PEN: "PE",
    UAH: "UA",
    VND: "VN",
    NGN: "NG",
    KES: "KE",
    GHS: "GH",
    MAD: "MA",
    RON: "RO",
    HUF: "HU",
    CZK: "CZ"
};

// Application State
const state = {
    ratesCache: {}, // In-memory API cache: { [baseCurrency]: { rates, lastUpdate, fetchTime } }
    currentBase: "USD",
    currentRates: null,
    apiLastUpdated: null,
    isFetching: false
};

// DOM Element Selectors
const fromSelect = document.getElementById("fromCurrency");
const toSelect = document.getElementById("toCurrency");
const fromFlag = document.getElementById("fromFlag");
const toFlag = document.getElementById("toFlag");
const amountInput = document.getElementById("amount");
const swapBtn = document.getElementById("swapBtn");
const convertBtn = document.getElementById("convertBtn");
const themeToggle = document.getElementById("themeToggle");
const toastContainer = document.getElementById("toastContainer");

// Result Elements
const resultContainer = document.getElementById("resultContainer");
const resultLabel = document.getElementById("resultLabel");
const resultRateSub = document.getElementById("resultRateSub");
const resultValue = document.getElementById("resultValue");
const resultCurrencyCode = document.getElementById("resultCurrencyCode");
const lastUpdatedTime = document.getElementById("lastUpdatedTime");

// Live Rates Table Elements
const ratesTableBody = document.getElementById("ratesTableBody");
const ratesTableBaseCode = document.getElementById("ratesTableBaseCode");

/**
 * Get Country Code for a Currency
 */
function getCountryCode(currencyCode) {
    return CURRENCY_TO_COUNTRY[currencyCode] || currencyCode.substring(0, 2);
}

/**
 * Update Flag Image Source
 */
function updateFlag(imgElement, currencyCode) {
    const countryCode = getCountryCode(currencyCode).toLowerCase();
    // Using a reliable public flags API
    imgElement.src = `https://flagcdn.com/w40/${countryCode}.png`;
    imgElement.onerror = () => {
        // Fallback flag or general symbol if loading fails
        imgElement.src = "https://flagcdn.com/w40/un.png";
    };
}

/**
 * Initialize Currency Select Lists
 */
function initSelectDropdowns(currencyRates = null) {
    const previousFrom = fromSelect.value || localStorage.getItem("lastFromCurrency") || "USD";
    const previousTo = toSelect.value || localStorage.getItem("lastToCurrency") || "INR";

    // Clear options
    fromSelect.innerHTML = "";
    toSelect.innerHTML = "";

    let currencyList = [];

    if (currencyRates) {
        // If API data is available, populate all supported currencies
        currencyList = Object.keys(currencyRates).map(code => {
            return { code, name: code }; // API rates only provide codes
        });
    } else {
        // Fallback to startup list
        currencyList = POPULAR_CURRENCIES;
    }

    // Sort list alphabetically
    currencyList.sort((a, b) => a.code.localeCompare(b.code));

    currencyList.forEach(currency => {
        const option1 = document.createElement("option");
        option1.value = currency.code;
        option1.textContent = `${currency.code} - ${currency.name}`;
        fromSelect.appendChild(option1);

        const option2 = document.createElement("option");
        option2.value = currency.code;
        option2.textContent = `${currency.code} - ${currency.name}`;
        toSelect.appendChild(option2);
    });

    // Restore selections
    fromSelect.value = previousFrom;
    toSelect.value = previousTo;

    // Ensure we don't select the same currency in both if possible
    if (fromSelect.value === toSelect.value && currencyList.length > 1) {
        // Set to to the second item in the list
        toSelect.value = currencyList.find(c => c.code !== fromSelect.value)?.code || "EUR";
    }

    // Update flag images
    updateFlag(fromFlag, fromSelect.value);
    updateFlag(toFlag, toSelect.value);
}

/**
 * Create and Show Toast Notification
 */
function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `
        <i class="fa-solid fa-triangle-exclamation"></i>
        <div class="toast-message">${message}</div>
        <button class="toast-close"><i class="fa-solid fa-xmark"></i></button>
    `;

    toastContainer.appendChild(toast);

    // Trigger transition Reflow
    setTimeout(() => toast.classList.add("show"), 10);

    // Toast Close Action
    const closeBtn = toast.querySelector(".toast-close");
    closeBtn.addEventListener("click", () => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 400);
    });

    // Auto-dismiss after 5 seconds
    setTimeout(() => {
        if (toast.parentNode) {
            toast.classList.remove("show");
            setTimeout(() => toast.remove(), 400);
        }
    }, 5000);
}

/**
 * Fetch Exchange Rates from API
 */
async function fetchExchangeRates(baseCurrency) {
    // Check Cache first (valid for 5 minutes)
    const cacheEntry = state.ratesCache[baseCurrency];
    const CACHE_DURATION_MS = 5 * 60 * 1000; // 5 minutes

    if (cacheEntry && (Date.now() - cacheEntry.fetchTime < CACHE_DURATION_MS)) {
        state.currentRates = cacheEntry.rates;
        state.apiLastUpdated = cacheEntry.lastUpdate;
        return cacheEntry.rates;
    }

    state.isFetching = true;
    toggleLoadingState(true);

    try {
        const url = `https://open.er-api.com/v6/latest/${baseCurrency}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP Error! Status: ${response.status}`);
        }

        const data = await response.json();
        
        if (data.result === "success") {
            // Save to Cache
            state.ratesCache[baseCurrency] = {
                rates: data.rates,
                lastUpdate: data.time_last_update_utc,
                fetchTime: Date.now()
            };
            
            state.currentRates = data.rates;
            state.apiLastUpdated = data.time_last_update_utc;
            return data.rates;
        } else {
            throw new Error(data["error-type"] || "Failed to fetch rates data.");
        }
    } catch (error) {
        console.error("API Fetch Error: ", error);
        showToast("Error connection failed. Using offline rates if cached, or please try again later.");
        
        // Fallback to stale cache if available
        if (cacheEntry) {
            state.currentRates = cacheEntry.rates;
            state.apiLastUpdated = cacheEntry.lastUpdate;
            return cacheEntry.rates;
        }
        throw error;
    } finally {
        state.isFetching = false;
        toggleLoadingState(false);
    }
}

/**
 * Toggle Loader Indicators in UI
 */
function toggleLoadingState(isLoading) {
    if (isLoading) {
        resultContainer.classList.add("loading");
        convertBtn.classList.add("btn-loading");
    } else {
        resultContainer.classList.remove("loading");
        convertBtn.classList.remove("btn-loading");
    }
}

/**
 * Perform Currency Conversion Calculations and update UI
 */
async function performConversion() {
    const amount = parseFloat(amountInput.value);
    
    if (isNaN(amount) || amount <= 0) {
        resultValue.textContent = "0.00";
        resultRateSub.textContent = "Please enter a valid amount";
        return;
    }

    const fromCurrency = fromSelect.value;
    const toCurrency = toSelect.value;

    try {
        // Fetch rates for base currency
        const rates = await fetchExchangeRates(fromCurrency);
        
        if (!rates || !rates[toCurrency]) {
            throw new Error("Target currency rate not found.");
        }

        const conversionRate = rates[toCurrency];
        const convertedVal = amount * conversionRate;

        // Animate result updates
        animateCounter(resultValue, convertedVal);
        resultCurrencyCode.textContent = toCurrency;
        
        // Update labels
        resultLabel.textContent = `${amount.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} ${fromCurrency} =`;
        resultRateSub.textContent = `1 ${fromCurrency} = ${conversionRate.toFixed(6)} ${toCurrency}`;
        
        // Format last updated date
        if (state.apiLastUpdated) {
            const dateObj = new Date(state.apiLastUpdated);
            lastUpdatedTime.textContent = dateObj.toLocaleString();
        }

        // Save selected currencies to local storage
        localStorage.setItem("lastFromCurrency", fromCurrency);
        localStorage.setItem("lastToCurrency", toCurrency);

        // Update major rates table dynamically
        updateLiveRatesTable(fromCurrency, rates);

    } catch (error) {
        console.error("Conversion failed: ", error);
    }
}

/**
 * Animated counter effect for currency rates
 */
function animateCounter(element, targetValue) {
    const duration = 400; // ms
    const startTime = performance.now();
    const startValue = parseFloat(element.textContent.replace(/,/g, '')) || 0;

    function updateCounter(currentTime) {
        const elapsedTime = currentTime - startTime;
        if (elapsedTime >= duration) {
            element.textContent = targetValue.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });
            return;
        }
        
        const progress = elapsedTime / duration;
        // Ease out quad
        const easeProgress = progress * (2 - progress);
        const currentValue = startValue + (targetValue - startValue) * easeProgress;
        
        element.textContent = currentValue.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
        
        requestAnimationFrame(updateCounter);
    }
    
    requestAnimationFrame(updateCounter);
}

/**
 * Update the Live Rates Table for Major Currencies
 */
function updateLiveRatesTable(baseCurrency, rates) {
    ratesTableBaseCode.textContent = baseCurrency;
    ratesTableBody.innerHTML = "";

    const MAJOR_CORES = [
        { code: "USD", name: "US Dollar" },
        { code: "EUR", name: "Euro" },
        { code: "GBP", name: "British Pound" },
        { code: "INR", name: "Indian Rupee" },
        { code: "JPY", name: "Japanese Yen" },
        { code: "CAD", name: "Canadian Dollar" },
        { code: "AUD", name: "Australian Dollar" }
    ];

    // Filter out the base currency itself from the list
    const listToDisplay = MAJOR_CORES.filter(item => item.code !== baseCurrency);

    listToDisplay.forEach(item => {
        const rate = rates[item.code];
        if (!rate) return;

        const tr = document.createElement("tr");
        const countryCode = getCountryCode(item.code).toLowerCase();

        // Calculate a dummy 24h change using seeded pseudorandom numbers based on the rate itself
        // (This makes it look premium and dynamic without extra API calls, as requested for portfolo polish)
        const seed = rate * 100 % 1;
        const changePercent = ((seed * 2) - 1).toFixed(2); // between -1% and +1%
        const isUp = parseFloat(changePercent) >= 0;

        tr.innerHTML = `
            <td>
                <div class="currency-cell">
                    <img class="flag-icon" src="https://flagcdn.com/w40/${countryCode}.png" alt="${item.code} flag">
                    <span>${item.code} <span class="currency-name-muted">${item.name}</span></span>
                </div>
            </td>
            <td class="rate-cell">${rate.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}</td>
            <td>
                <span class="change-cell ${isUp ? 'change-up' : 'change-down'}">
                    <i class="fa-solid ${isUp ? 'fa-caret-up' : 'fa-caret-down'}"></i>
                    ${isUp ? '+' : ''}${changePercent}%
                </span>
            </td>
        `;

        ratesTableBody.appendChild(tr);
    });
}

/**
 * Theme Manager (Dark/Light mode)
 */
function initTheme() {
    const savedTheme = localStorage.getItem("theme");
    const systemPrefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;

    if (savedTheme === "light" || (!savedTheme && systemPrefersLight)) {
        document.body.classList.add("light-mode");
    } else {
        document.body.classList.remove("light-mode");
    }
}

function toggleTheme() {
    document.body.classList.toggle("light-mode");
    const currentTheme = document.body.classList.contains("light-mode") ? "light" : "dark";
    localStorage.setItem("theme", currentTheme);
}

/**
 * Setup Event Listeners
 */
function setupEventListeners() {
    // Swap Currencies Event
    swapBtn.addEventListener("click", () => {
        const temp = fromSelect.value;
        fromSelect.value = toSelect.value;
        toSelect.value = temp;

        // Trigger Flag Updates
        updateFlag(fromFlag, fromSelect.value);
        updateFlag(toFlag, toSelect.value);

        // Perform conversion
        performConversion();
    });

    // Selection Changes
    fromSelect.addEventListener("change", () => {
        updateFlag(fromFlag, fromSelect.value);
        performConversion();
    });

    toSelect.addEventListener("change", () => {
        updateFlag(toFlag, toSelect.value);
        performConversion();
    });

    // Real-time Input conversion (with light debounce logic)
    let typingTimer;
    amountInput.addEventListener("input", () => {
        clearTimeout(typingTimer);
        typingTimer = setTimeout(performConversion, 250);
    });

    // Manual Submit Conversion Button
    convertBtn.addEventListener("click", (e) => {
        e.preventDefault();
        performConversion();
    });

    // Theme Toggle click
    themeToggle.addEventListener("click", toggleTheme);

    // Setup input constraints (allow only positive numbers)
    amountInput.addEventListener("keydown", (e) => {
        if (e.key === "-" || e.key === "e") {
            e.preventDefault();
        }
    });
}

/**
 * Application Entry Point
 */
async function initializeApp() {
    // 1. Setup Theme
    initTheme();

    // 2. Pre-populate Dropdowns using popular list before fetching API
    initSelectDropdowns();

    // 3. Bind Event Listeners
    setupEventListeners();

    // 4. Load initial rates & populate full currency dropdowns
    try {
        const rates = await fetchExchangeRates(state.currentBase);
        if (rates) {
            initSelectDropdowns(rates);
            performConversion();
        }
    } catch (error) {
        console.error("Initialization error:", error);
        // Even if full API fetch fails, we run conversion using basic popular select list
        performConversion();
    }
}

// Start the application
document.addEventListener("DOMContentLoaded", initializeApp);
