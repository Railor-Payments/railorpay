import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { Loader2, X, Check, Trash2, Info, Upload, Image as ImageIcon, ChevronDown, ChevronUp } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useAuth } from "@/hooks/useAuth";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import confetti from "canvas-confetti";

// Comprehensive country list with ISO 3166-1 alpha-2 codes for flag-icons CSS library
const COUNTRIES = [
  { name: "Afghanistan", flag: "af" },
  { name: "Albania", flag: "al" },
  { name: "Algeria", flag: "dz" },
  { name: "American Samoa", flag: "as" },
  { name: "Andorra", flag: "ad" },
  { name: "Angola", flag: "ao" },
  { name: "Anguilla", flag: "ai" },
  { name: "Antarctica", flag: "aq" },
  { name: "Antigua and Barbuda", flag: "ag" },
  { name: "Argentina", flag: "ar" },
  { name: "Armenia", flag: "am" },
  { name: "Aruba", flag: "aw" },
  { name: "Australia", flag: "au" },
  { name: "Austria", flag: "at" },
  { name: "Azerbaijan", flag: "az" },
  { name: "Bahamas", flag: "bs" },
  { name: "Bahrain", flag: "bh" },
  { name: "Bangladesh", flag: "bd" },
  { name: "Barbados", flag: "bb" },
  { name: "Belarus", flag: "by" },
  { name: "Belgium", flag: "be" },
  { name: "Belize", flag: "bz" },
  { name: "Benin", flag: "bj" },
  { name: "Bermuda", flag: "bm" },
  { name: "Bhutan", flag: "bt" },
  { name: "Bolivia", flag: "bo" },
  { name: "Bosnia and Herzegovina", flag: "ba" },
  { name: "Botswana", flag: "bw" },
  { name: "Brazil", flag: "br" },
  { name: "British Indian Ocean Territory", flag: "io" },
  { name: "Brunei", flag: "bn" },
  { name: "Bulgaria", flag: "bg" },
  { name: "Burkina Faso", flag: "bf" },
  { name: "Burundi", flag: "bi" },
  { name: "Cambodia", flag: "kh" },
  { name: "Cameroon", flag: "cm" },
  { name: "Canada", flag: "ca" },
  { name: "Cape Verde", flag: "cv" },
  { name: "Cayman Islands", flag: "ky" },
  { name: "Central African Republic", flag: "cf" },
  { name: "Chad", flag: "td" },
  { name: "Chile", flag: "cl" },
  { name: "China", flag: "cn" },
  { name: "Christmas Island", flag: "cx" },
  { name: "Cocos (Keeling) Islands", flag: "cc" },
  { name: "Colombia", flag: "co" },
  { name: "Comoros", flag: "km" },
  { name: "Congo", flag: "cg" },
  { name: "Cook Islands", flag: "ck" },
  { name: "Costa Rica", flag: "cr" },
  { name: "Croatia", flag: "hr" },
  { name: "Cuba", flag: "cu" },
  { name: "Cyprus", flag: "cy" },
  { name: "Czech Republic", flag: "cz" },
  { name: "Denmark", flag: "dk" },
  { name: "Djibouti", flag: "dj" },
  { name: "Dominica", flag: "dm" },
  { name: "Dominican Republic", flag: "do" },
  { name: "East Timor", flag: "tl" },
  { name: "Ecuador", flag: "ec" },
  { name: "Egypt", flag: "eg" },
  { name: "El Salvador", flag: "sv" },
  { name: "Equatorial Guinea", flag: "gq" },
  { name: "Eritrea", flag: "er" },
  { name: "Estonia", flag: "ee" },
  { name: "Ethiopia", flag: "et" },
  { name: "Falkland Islands", flag: "fk" },
  { name: "Faroe Islands", flag: "fo" },
  { name: "Fiji", flag: "fj" },
  { name: "Finland", flag: "fi" },
  { name: "France", flag: "fr" },
  { name: "French Guiana", flag: "gf" },
  { name: "French Polynesia", flag: "pf" },
  { name: "Gabon", flag: "ga" },
  { name: "Gambia", flag: "gm" },
  { name: "Georgia", flag: "ge" },
  { name: "Germany", flag: "de" },
  { name: "Ghana", flag: "gh" },
  { name: "Gibraltar", flag: "gi" },
  { name: "Greece", flag: "gr" },
  { name: "Greenland", flag: "gl" },
  { name: "Grenada", flag: "gd" },
  { name: "Guadeloupe", flag: "gp" },
  { name: "Guam", flag: "gu" },
  { name: "Guatemala", flag: "gt" },
  { name: "Guinea", flag: "gn" },
  { name: "Guinea-Bissau", flag: "gw" },
  { name: "Guyana", flag: "gy" },
  { name: "Haiti", flag: "ht" },
  { name: "Honduras", flag: "hn" },
  { name: "Hong Kong", flag: "hk" },
  { name: "Hungary", flag: "hu" },
  { name: "Iceland", flag: "is" },
  { name: "India", flag: "in" },
  { name: "Indonesia", flag: "id" },
  { name: "Iran", flag: "ir" },
  { name: "Iraq", flag: "iq" },
  { name: "Ireland", flag: "ie" },
  { name: "Israel", flag: "il" },
  { name: "Italy", flag: "it" },
  { name: "Ivory Coast", flag: "ci" },
  { name: "Jamaica", flag: "jm" },
  { name: "Japan", flag: "jp" },
  { name: "Jordan", flag: "jo" },
  { name: "Kazakhstan", flag: "kz" },
  { name: "Kenya", flag: "ke" },
  { name: "Kiribati", flag: "ki" },
  { name: "Kuwait", flag: "kw" },
  { name: "Kyrgyzstan", flag: "kg" },
  { name: "Laos", flag: "la" },
  { name: "Latvia", flag: "lv" },
  { name: "Lebanon", flag: "lb" },
  { name: "Lesotho", flag: "ls" },
  { name: "Liberia", flag: "lr" },
  { name: "Libya", flag: "ly" },
  { name: "Liechtenstein", flag: "li" },
  { name: "Lithuania", flag: "lt" },
  { name: "Luxembourg", flag: "lu" },
  { name: "Macau", flag: "mo" },
  { name: "Madagascar", flag: "mg" },
  { name: "Malawi", flag: "mw" },
  { name: "Malaysia", flag: "my" },
  { name: "Maldives", flag: "mv" },
  { name: "Mali", flag: "ml" },
  { name: "Malta", flag: "mt" },
  { name: "Marshall Islands", flag: "mh" },
  { name: "Martinique", flag: "mq" },
  { name: "Mauritania", flag: "mr" },
  { name: "Mauritius", flag: "mu" },
  { name: "Mayotte", flag: "yt" },
  { name: "Mexico", flag: "mx" },
  { name: "Micronesia", flag: "fm" },
  { name: "Moldova", flag: "md" },
  { name: "Monaco", flag: "mc" },
  { name: "Mongolia", flag: "mn" },
  { name: "Montenegro", flag: "me" },
  { name: "Montserrat", flag: "ms" },
  { name: "Morocco", flag: "ma" },
  { name: "Mozambique", flag: "mz" },
  { name: "Myanmar", flag: "mm" },
  { name: "Namibia", flag: "na" },
  { name: "Nauru", flag: "nr" },
  { name: "Nepal", flag: "np" },
  { name: "Netherlands", flag: "nl" },
  { name: "New Caledonia", flag: "nc" },
  { name: "New Zealand", flag: "nz" },
  { name: "Nicaragua", flag: "ni" },
  { name: "Niger", flag: "ne" },
  { name: "Nigeria", flag: "ng" },
  { name: "Niue", flag: "nu" },
  { name: "Norfolk Island", flag: "nf" },
  { name: "North Korea", flag: "kp" },
  { name: "North Macedonia", flag: "mk" },
  { name: "Northern Mariana Islands", flag: "mp" },
  { name: "Norway", flag: "no" },
  { name: "Oman", flag: "om" },
  { name: "Pakistan", flag: "pk" },
  { name: "Palau", flag: "pw" },
  { name: "Palestine", flag: "ps" },
  { name: "Panama", flag: "pa" },
  { name: "Papua New Guinea", flag: "pg" },
  { name: "Paraguay", flag: "py" },
  { name: "Peru", flag: "pe" },
  { name: "Philippines", flag: "ph" },
  { name: "Pitcairn", flag: "pn" },
  { name: "Poland", flag: "pl" },
  { name: "Portugal", flag: "pt" },
  { name: "Puerto Rico", flag: "pr" },
  { name: "Qatar", flag: "qa" },
  { name: "Reunion", flag: "re" },
  { name: "Romania", flag: "ro" },
  { name: "Russia", flag: "ru" },
  { name: "Rwanda", flag: "rw" },
  { name: "Saint Helena", flag: "sh" },
  { name: "Saint Kitts and Nevis", flag: "kn" },
  { name: "Saint Lucia", flag: "lc" },
  { name: "Saint Pierre and Miquelon", flag: "pm" },
  { name: "Saint Vincent and the Grenadines", flag: "vc" },
  { name: "Samoa", flag: "ws" },
  { name: "San Marino", flag: "sm" },
  { name: "Sao Tome and Principe", flag: "st" },
  { name: "Saudi Arabia", flag: "sa" },
  { name: "Senegal", flag: "sn" },
  { name: "Serbia", flag: "rs" },
  { name: "Seychelles", flag: "sc" },
  { name: "Sierra Leone", flag: "sl" },
  { name: "Singapore", flag: "sg" },
  { name: "Slovakia", flag: "sk" },
  { name: "Slovenia", flag: "si" },
  { name: "Solomon Islands", flag: "sb" },
  { name: "Somalia", flag: "so" },
  { name: "South Africa", flag: "za" },
  { name: "South Georgia", flag: "gs" },
  { name: "South Korea", flag: "kr" },
  { name: "South Sudan", flag: "ss" },
  { name: "Spain", flag: "es" },
  { name: "Sri Lanka", flag: "lk" },
  { name: "Sudan", flag: "sd" },
  { name: "Suriname", flag: "sr" },
  { name: "Sweden", flag: "se" },
  { name: "Switzerland", flag: "ch" },
  { name: "Syria", flag: "sy" },
  { name: "Taiwan", flag: "tw" },
  { name: "Tajikistan", flag: "tj" },
  { name: "Tanzania", flag: "tz" },
  { name: "Thailand", flag: "th" },
  { name: "Togo", flag: "tg" },
  { name: "Tokelau", flag: "tk" },
  { name: "Tonga", flag: "to" },
  { name: "Trinidad and Tobago", flag: "tt" },
  { name: "Tunisia", flag: "tn" },
  { name: "Turkey", flag: "tr" },
  { name: "Turkmenistan", flag: "tm" },
  { name: "Turks and Caicos Islands", flag: "tc" },
  { name: "Tuvalu", flag: "tv" },
  { name: "Uganda", flag: "ug" },
  { name: "Ukraine", flag: "ua" },
  { name: "United Arab Emirates", flag: "ae" },
  { name: "United Kingdom", flag: "gb" },
  { name: "United States", flag: "us" },
  { name: "Uruguay", flag: "uy" },
  { name: "Uzbekistan", flag: "uz" },
  { name: "Vanuatu", flag: "vu" },
  { name: "Vatican City", flag: "va" },
  { name: "Venezuela", flag: "ve" },
  { name: "Vietnam", flag: "vn" },
  { name: "Virgin Islands, British", flag: "vg" },
  { name: "Virgin Islands, U.S.", flag: "vi" },
  { name: "Wallis and Futuna", flag: "wf" },
  { name: "Western Sahara", flag: "eh" },
  { name: "Yemen", flag: "ye" },
  { name: "Zambia", flag: "zm" },
  { name: "Zimbabwe", flag: "zw" },
].sort((a, b) => a.name.localeCompare(b.name));

type BusinessType = "unregistered" | "registered" | "nonprofit";

// Business category options
const BUSINESS_CATEGORIES = [
  "IT Consulting",
  "Crypto",
  "Product",
  "E-commerce",
  "SaaS",
  "Finance",
  "Healthcare",
  "Education",
  "Real Estate",
  "Marketing",
  "Legal Services",
  "Food & Beverage",
  "Retail",
  "Entertainment",
  "Travel & Hospitality",
  "Other",
];

interface ActivationStatus {
  activated: boolean;
  activatedAt: string | null;
  country: string | null;
  businessType: string | null;
  walletAddressesCount: number;
  hasRequiredFields: boolean;
  hasWalletAddresses: boolean;
}

interface WalletAddress {
  id: string;
  walletAddress: string;
  paymentWalletAddress: string;
  createdAt: string;
}

type Step = "location" | "type" | "details" | "wallets" | "review";

export default function ActivateBusiness() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { merchant } = useAuth();
  const [currentStep, setCurrentStep] = useState<Step>("location");
  const [country, setCountry] = useState<string>("");
  const [addressLine1, setAddressLine1] = useState<string>("");
  const [addressLine2, setAddressLine2] = useState<string>("");
  const [city, setCity] = useState<string>("");
  const [state, setState] = useState<string>("");
  const [postalCode, setPostalCode] = useState<string>("");
  const [businessType, setBusinessType] = useState<BusinessType | "">("");
  const [businessName, setBusinessName] = useState<string>("");
  const [businessEmail, setBusinessEmail] = useState<string>("");
  const [businessCategory, setBusinessCategory] = useState<string>("");
  const [businessProfilePhoto, setBusinessProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [walletAddress, setWalletAddress] = useState<string>("");
  const hasAutoAddedWallet = useRef(false);
  const [isAddressExpanded, setIsAddressExpanded] = useState<boolean>(false);

  // Fetch activation status
  const { data: activationStatus, isLoading: statusLoading } = useQuery<ActivationStatus>({
    queryKey: ["/api/business/activation-status"],
    staleTime: 5 * 60 * 1000, // 5 minutes - doesn't change often
    gcTime: 15 * 60 * 1000, // 15 minutes cache
    refetchOnWindowFocus: false,
  });

  // Fetch wallet addresses
  const { data: walletAddresses = [], refetch: refetchWallets } = useQuery<WalletAddress[]>({
    queryKey: ["/api/business/wallet-addresses"],
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes cache
    refetchOnWindowFocus: false,
  });

  // Initialize form with existing data
  useEffect(() => {
    if (activationStatus) {
      if (activationStatus.country) setCountry(activationStatus.country);
      if (activationStatus.businessType) setBusinessType(activationStatus.businessType as BusinessType);

      // If already activated, redirect to dashboard
      if (activationStatus.activated) {
        setLocation("/dashboard");
      }
    }
  }, [activationStatus, setLocation]);

  // Fetch existing profile data for business details
  const { data: existingProfile } = useQuery<{
    businessName?: string;
    logoUrl?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  }>({
    queryKey: ["/api/merchant/profile"],
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 15 * 60 * 1000, // 15 minutes cache
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (existingProfile) {
      if (existingProfile.businessName) setBusinessName(existingProfile.businessName);
      if (existingProfile.logoUrl) {
        setUploadedPhotoUrl(existingProfile.logoUrl);
        setProfilePhotoPreview(existingProfile.logoUrl);
      }
      if (existingProfile.addressLine1) setAddressLine1(existingProfile.addressLine1);
      if (existingProfile.addressLine2) setAddressLine2(existingProfile.addressLine2);
      if (existingProfile.city) setCity(existingProfile.city);
      if (existingProfile.state) setState(existingProfile.state);
      if (existingProfile.postalCode) setPostalCode(existingProfile.postalCode);
    }
  }, [existingProfile]);

  // Add wallet address mutation
  const addWalletMutation = useMutation({
    mutationFn: async (address: string) => {
      return await apiRequest("POST", "/api/business/wallet-addresses", {
        paymentWalletAddress: address,
      });
    },
    onSuccess: () => {
      toast({
        title: "Wallet address added",
        description: "Wallet address has been added successfully.",
      });
      setWalletAddress("");
      refetchWallets();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add wallet address",
        variant: "destructive",
      });
    },
  });

  // Auto-add connected wallet address when reaching wallets step
  useEffect(() => {
    if (
      currentStep === "wallets" &&
      merchant?.walletAddress &&
      !hasAutoAddedWallet.current &&
      !addWalletMutation.isPending
    ) {
      const connectedWallet = merchant.walletAddress.toLowerCase();
      // Check if the connected wallet is already in the list
      const isAlreadyAdded = walletAddresses.some(
        (w) => w.paymentWalletAddress.toLowerCase() === connectedWallet
      );

      // Auto-add if not already in list and we have no wallets yet
      if (!isAlreadyAdded && walletAddresses.length === 0) {
        hasAutoAddedWallet.current = true;
        addWalletMutation.mutate(connectedWallet);
      } else if (isAlreadyAdded) {
        // Mark as added if it's already in the list (e.g., user navigated back and forth)
        hasAutoAddedWallet.current = true;
      }
    }
  }, [currentStep, merchant?.walletAddress, walletAddresses, addWalletMutation]);

  // Delete wallet address mutation
  const deleteWalletMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/business/wallet-addresses/${id}`);
    },
    onSuccess: () => {
      toast({
        title: "Wallet address removed",
        description: "Wallet address has been removed successfully.",
      });
      refetchWallets();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to remove wallet address",
        variant: "destructive",
      });
    },
  });

  // Upload business profile photo mutation
  const uploadPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("logo", file);
      const response = await fetch("/api/merchant/profile/upload", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!response.ok) {
        let errorMessage = "Failed to upload image";
        try {
          const error = await response.json();
          errorMessage = error.error || errorMessage;
        } catch (e) {
          const text = await response.text();
          errorMessage = text || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        return await response.json();
      } else {
        throw new Error("Invalid response format from server");
      }
    },
    onSuccess: (data) => {
      setUploadedPhotoUrl(data.logoUrl);
      setProfilePhotoPreview(data.logoUrl);
      toast({
        title: "Photo uploaded",
        description: "Business profile photo uploaded successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Upload failed",
        description: error.message || "Failed to upload photo",
        variant: "destructive",
      });
    },
  });

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      if (!allowedTypes.includes(file.type)) {
        toast({
          title: "Invalid file type",
          description: "Please upload an image file (JPEG, PNG, GIF, or WebP)",
          variant: "destructive",
        });
        return;
      }

      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Please upload an image smaller than 5MB",
          variant: "destructive",
        });
        return;
      }

      setBusinessProfilePhoto(file);

      // Create preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfilePhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);

      // Upload immediately
      setIsUploadingPhoto(true);
      uploadPhotoMutation.mutate(file, {
        onSettled: () => {
          setIsUploadingPhoto(false);
        },
      });
    }
  };

  // Celebrate with confetti animation
  const celebrateWithConfetti = () => {
    const duration = 3000;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

    function randomInRange(min: number, max: number) {
      return Math.random() * (max - min) + min;
    }

    const interval: NodeJS.Timeout = setInterval(function () {
      const timeLeft = animationEnd - Date.now();

      if (timeLeft <= 0) {
        return clearInterval(interval);
      }

      const particleCount = 50 * (timeLeft / duration);

      // Launch confetti from multiple positions
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 }
      });
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 }
      });
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.3, 0.7), y: Math.random() - 0.2 }
      });
    }, 250);

    // Big burst from center
    confetti({
      ...defaults,
      particleCount: 100,
      origin: { x: 0.5, y: 0.5 },
      colors: ['#FFD700', '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE']
    });

    // Side bursts
    setTimeout(() => {
      confetti({
        ...defaults,
        particleCount: 50,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.5 },
        colors: ['#FFD700', '#FF6B6B', '#4ECDC4']
      });
      confetti({
        ...defaults,
        particleCount: 50,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.5 },
        colors: ['#45B7D1', '#FFA07A', '#98D8C8']
      });
    }, 500);
  };

  // Activate business mutation
  const activateMutation = useMutation({
    mutationFn: async () => {
      const payload: any = {
        country,
        businessType,
        businessName,
        businessEmail,
        businessCategory,
        addressLine1: addressLine1.trim() || undefined,
        addressLine2: addressLine2.trim() || undefined,
        city: city.trim() || undefined,
        state: state.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
      };
      
      // Only include logoUrl if it exists
      if (uploadedPhotoUrl) {
        payload.logoUrl = uploadedPhotoUrl;
      }
      
      return await apiRequest("POST", "/api/business/activate", payload);
    },
    onSuccess: () => {
      // Trigger confetti celebration
      celebrateWithConfetti();

      toast({
        title: "Business activated",
        description: "Your business has been activated successfully. You can now use live mode.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/business/activation-status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/merchant/profile"] });
      setLocation("/dashboard");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to activate business",
        variant: "destructive",
      });
    },
  });

  const handleAddWallet = () => {
    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      toast({
        title: "Invalid address",
        description: "Please enter a valid wallet address (0x followed by 40 hexadecimal characters)",
        variant: "destructive",
      });
      return;
    }
    addWalletMutation.mutate(walletAddress);
  };

  const handleNext = () => {
    if (currentStep === "location") {
      if (!country) {
        toast({
          title: "Country required",
          description: "Please select a country",
          variant: "destructive",
        });
        return;
      }
      setCurrentStep("type");
    } else if (currentStep === "type") {
      if (!businessType) {
        toast({
          title: "Business type required",
          description: "Please select a business type",
          variant: "destructive",
        });
        return;
      }
      setCurrentStep("details");
    } else if (currentStep === "details") {
      if (!businessName.trim()) {
        toast({
          title: "Business name required",
          description: "Please enter your business name",
          variant: "destructive",
        });
        return;
      }
      if (!businessEmail.trim()) {
        toast({
          title: "Business email required",
          description: "Please enter your business email",
          variant: "destructive",
        });
        return;
      }
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(businessEmail)) {
        toast({
          title: "Invalid email",
          description: "Please enter a valid email address",
          variant: "destructive",
        });
        return;
      }
      if (!businessCategory) {
        toast({
          title: "Business category required",
          description: "Please select a business category",
          variant: "destructive",
        });
        return;
      }
      // Business profile photo is optional
      setCurrentStep("wallets");
    } else if (currentStep === "wallets") {
      if (walletAddresses.length === 0) {
        toast({
          title: "Wallet address required",
          description: "Please add at least one wallet address",
          variant: "destructive",
        });
        return;
      }
      setCurrentStep("review");
    }
  };

  const handleBack = () => {
    if (currentStep === "location") {
      // If on first step, go back to dashboard
      setLocation("/dashboard");
    } else if (currentStep === "type") {
      setCurrentStep("location");
    } else if (currentStep === "details") {
      setCurrentStep("type");
    } else if (currentStep === "wallets") {
      setCurrentStep("details");
    } else if (currentStep === "review") {
      setCurrentStep("wallets");
    }
  };

  const handleActivate = () => {
    if (!country || !businessType || !businessName || !businessEmail || !businessCategory || walletAddresses.length === 0) {
      toast({
        title: "Missing information",
        description: "Please complete all required fields",
        variant: "destructive",
      });
      return;
    }
    activateMutation.mutate();
  };

  const steps: { id: Step; label: string; completed: boolean }[] = [
    {
      id: "location",
      label: "Business location",
      completed: currentStep !== "location" && !!country,
    },
    {
      id: "type",
      label: "Business type",
      completed: currentStep !== "type" && currentStep !== "location" && !!businessType,
    },
    {
      id: "details",
      label: "Business details",
      completed: currentStep !== "details" &&
        currentStep !== "type" &&
        currentStep !== "location" &&
        !!businessName &&
        !!businessEmail &&
        !!businessCategory,
    },
    {
      id: "wallets",
      label: "Add wallet address",
      completed: currentStep !== "wallets" &&
        currentStep !== "details" &&
        currentStep !== "type" &&
        currentStep !== "location" &&
        walletAddresses.length > 0,
    },
    {
      id: "review",
      label: "Review and submit",
      completed: false,
    },
  ];

  if (statusLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-4xl">
        <div className="mb-8">
          <Button
            variant="ghost"
            onClick={() => setLocation("/dashboard")}
            className="mb-4"
          >
            <X className="w-4 h-4 mr-2" />
            Close
          </Button>
          <h1 className="text-3xl font-bold mb-2">Activate your business</h1>
          <p className="text-muted-foreground">
            Complete your business profile to enable live mode and start accepting payments
          </p>
        </div>

        {/* Progress Steps */}
        <div className="mb-8 flex items-center gap-4">
          {steps.map((step, index) => (
            <div key={step.id} className="flex items-center flex-1">
              <div className="flex flex-col items-center flex-1">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${step.completed
                    ? "bg-primary border-primary text-primary-foreground"
                    : currentStep === step.id
                      ? "border-primary text-primary"
                      : "border-muted text-muted-foreground"
                    }`}
                >
                  {step.completed ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <span className="text-sm font-semibold">{index + 1}</span>
                  )}
                </div>
                <span className="text-xs mt-2 text-center text-muted-foreground">
                  {step.label}
                </span>
              </div>
              {index < steps.length - 1 && (
                <div
                  className={`h-0.5 w-full mx-2 ${step.completed ? "bg-primary" : "bg-muted"
                    }`}
                />
              )}
            </div>
          ))}
        </div>

        {/* Step Content */}
        <Card>
          <CardHeader>
            <CardTitle>
              {currentStep === "location" && "Let's start with your business location"}
              {currentStep === "type" && "Select your business type"}
              {currentStep === "details" && "Business information"}
              {currentStep === "wallets" && "Add wallet addresses"}
              {currentStep === "review" && "Review and submit"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Step 1: Location */}
            {currentStep === "location" && (
              <div className="space-y-4">
                <div>
                  <Label htmlFor="country">Business location</Label>
                  <p className="text-sm text-muted-foreground mb-2">
                    This ensures we set up your business correctly
                  </p>
                  <Combobox
                    options={COUNTRIES.map((c) => ({
                      value: c.name,
                      label: c.name,
                      flag: c.flag,
                    }))}
                    value={country}
                    onValueChange={setCountry}
                    placeholder="Select a country"
                    searchPlaceholder="Search countries..."
                    emptyMessage="No country found."
                  />
                </div>

                {/* Optional Business Address Section */}
                <div className="space-y-4 pt-4 border-t">
                  <Collapsible open={isAddressExpanded} onOpenChange={setIsAddressExpanded}>
                    <CollapsibleTrigger className="w-full">
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-2">
                          <Label className="text-base cursor-pointer">Business address (optional)</Label>
                          <span className="text-sm text-muted-foreground">(This will be shown in the checkout)</span>
                        </div>
                        {isAddressExpanded ? (
                          <ChevronUp className="w-4 h-4 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-muted-foreground" />
                        )}
                      </div>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="space-y-4 pt-4">
                        <p className="text-sm text-muted-foreground">
                          Add your business address for verification and compliance purposes
                        </p>

                        <div className="space-y-3">
                          <div className="space-y-2">
                            <Label htmlFor="address-line1" className="text-sm">Street address</Label>
                            <Input
                              id="address-line1"
                              placeholder="123 Main Street"
                              value={addressLine1}
                              onChange={(e) => setAddressLine1(e.target.value)}
                            />
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="address-line2" className="text-sm">Apartment, suite, etc. (optional)</Label>
                            <Input
                              id="address-line2"
                              placeholder="Apt 4B"
                              value={addressLine2}
                              onChange={(e) => setAddressLine2(e.target.value)}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label htmlFor="city" className="text-sm">City</Label>
                              <Input
                                id="city"
                                placeholder="New York"
                                value={city}
                                onChange={(e) => setCity(e.target.value)}
                              />
                            </div>

                            <div className="space-y-2">
                              <Label htmlFor="state" className="text-sm">State / Province</Label>
                              <Input
                                id="state"
                                placeholder="NY"
                                value={state}
                                onChange={(e) => setState(e.target.value)}
                              />
                            </div>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="postal-code" className="text-sm">Postal / Zip code</Label>
                            <Input
                              id="postal-code"
                              placeholder="10001"
                              value={postalCode}
                              onChange={(e) => setPostalCode(e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                </div>
              </div>
            )}

            {/* Step 2: Business Type */}
            {currentStep === "type" && (
              <div className="space-y-4">
                <div className="space-y-3">
                  <Label>Business type</Label>
                  <div
                    className={`p-4 border-2 rounded-lg cursor-pointer transition-colors ${businessType === "unregistered"
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                      }`}
                    onClick={() => setBusinessType("unregistered")}
                  >
                    <div className="font-semibold mb-1">Unregistered business</div>
                    <div className="text-sm text-muted-foreground">
                      Owned by one person and not registered with the government
                    </div>
                  </div>
                  <div
                    className={`p-4 border-2 rounded-lg cursor-pointer transition-colors ${businessType === "registered"
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                      }`}
                    onClick={() => setBusinessType("registered")}
                  >
                    <div className="font-semibold mb-1">Registered business</div>
                    <div className="text-sm text-muted-foreground">
                      LLC, partnership, or corporation
                    </div>
                  </div>
                  <div
                    className={`p-4 border-2 rounded-lg cursor-pointer transition-colors ${businessType === "nonprofit"
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                      }`}
                    onClick={() => setBusinessType("nonprofit")}
                  >
                    <div className="font-semibold mb-1">Nonprofit organization</div>
                    <div className="text-sm text-muted-foreground">
                      Tax-exempt organization with 501(c)3 status
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: Business Details */}
            {currentStep === "details" && (
              <div className="space-y-6">
                {/* Business Name */}
                <div className="space-y-2">
                  <Label htmlFor="business-name">Business name <span className="text-destructive">*</span></Label>
                  <Input
                    id="business-name"
                    placeholder="Enter your business name"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    required
                  />
                </div>

                {/* Business Email */}
                <div className="space-y-2">
                  <Label htmlFor="business-email">Business email <span className="text-destructive">*</span></Label>
                  <Input
                    id="business-email"
                    type="email"
                    placeholder="Enter your business email"
                    value={businessEmail}
                    onChange={(e) => setBusinessEmail(e.target.value)}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    This email will be used for important business communications. If you don't have a business email, you can use your Gmail or Outlook email.
                  </p>
                </div>

                {/* Business Profile Photo (Optional) */}
                <div className="space-y-2">
                  <Label>Business profile photo <span className="text-muted-foreground text-xs font-normal">(optional)</span></Label>
                  <p className="text-xs text-muted-foreground">
                    This photo will be displayed in your profile sidebar and checkout pages
                  </p>
                  <div className="flex items-center gap-4">
                    {profilePhotoPreview ? (
                      <div className="relative">
                        <img
                          src={profilePhotoPreview}
                          alt="Business profile"
                          className="w-24 h-24 rounded-lg object-cover border border-border"
                        />
                        {isUploadingPhoto && (
                          <div className="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
                            <Loader2 className="w-6 h-6 animate-spin text-white" />
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="w-24 h-24 rounded-lg border-2 border-dashed border-border flex items-center justify-center bg-muted/50">
                        <ImageIcon className="w-8 h-8 text-muted-foreground" />
                      </div>
                    )}
                    <div className="flex-1">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
                        onChange={handlePhotoChange}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploadingPhoto || uploadPhotoMutation.isPending}
                      >
                        {isUploadingPhoto || uploadPhotoMutation.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Uploading...
                          </>
                        ) : (
                          <>
                            <Upload className="w-4 h-4 mr-2" />
                            {profilePhotoPreview ? "Change Photo" : "Upload Photo"}
                          </>
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground mt-1">
                        JPEG, PNG, GIF, or WebP (max 5MB)
                      </p>
                    </div>
                  </div>
                </div>

                {/* Business Category */}
                <div className="space-y-2">
                  <Label htmlFor="business-category">Business category <span className="text-destructive">*</span></Label>
                  <Select value={businessCategory} onValueChange={setBusinessCategory}>
                    <SelectTrigger id="business-category" className="w-full">
                      <SelectValue placeholder="Select your business category" />
                    </SelectTrigger>
                    <SelectContent>
                      {BUSINESS_CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Select the category that best describes your business
                  </p>
                </div>
              </div>
            )}

            {/* Step 3: Wallet Addresses */}
            {currentStep === "wallets" && (
              <div className="space-y-4">
                <div>
                  <Label>Wallet addresses for receiving payments</Label>
                  <p className="text-sm text-muted-foreground mb-4">
                    Add up to 2 wallet addresses where you want to receive payments. Only the primary wallet can be used for login.
                  </p>

                  {walletAddresses.length > 0 && (
                    <div className="space-y-2 mb-4">
                      {walletAddresses.map((wallet) => (
                        <div
                          key={wallet.id}
                          className="flex items-center justify-between p-3 border rounded-lg"
                        >
                          <span className="font-mono text-sm">{wallet.paymentWalletAddress}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteWalletMutation.mutate(wallet.id)}
                            disabled={deleteWalletMutation.isPending}
                          >
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {walletAddresses.length < 2 && (
                    <div className="flex gap-2">
                      <Input
                        placeholder="0x..."
                        value={walletAddress}
                        onChange={(e) => setWalletAddress(e.target.value)}
                        className="font-mono"
                      />
                      <Button
                        onClick={handleAddWallet}
                        disabled={addWalletMutation.isPending || !walletAddress}
                      >
                        {addWalletMutation.isPending ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          "Add"
                        )}
                      </Button>
                    </div>
                  )}

                  {walletAddresses.length >= 2 && (
                    <Alert>
                      <Info className="w-4 h-4" />
                      <AlertDescription>
                        Maximum of 2 wallet addresses reached. Only the primary wallet can be used for login.
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              </div>
            )}

            {/* Step 5: Review */}
            {currentStep === "review" && (
              <div className="space-y-4">
                <div>
                  <Label className="text-muted-foreground">Country</Label>
                  <p className="text-lg">{country}</p>
                </div>
                {(addressLine1 || city || state || postalCode) && (
                  <div>
                    <Label className="text-muted-foreground">Business Address</Label>
                    <div className="text-lg space-y-1">
                      {addressLine1 && <p>{addressLine1}</p>}
                      {addressLine2 && <p>{addressLine2}</p>}
                      <p>
                        {[city, state, postalCode].filter(Boolean).join(", ")}
                      </p>
                    </div>
                  </div>
                )}
                <div>
                  <Label className="text-muted-foreground">Business Type</Label>
                  <p className="text-lg capitalize">{businessType.replace("-", " ")}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Business Name</Label>
                  <p className="text-lg">{businessName}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Business Email</Label>
                  <p className="text-lg">{businessEmail}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Business Category</Label>
                  <p className="text-lg">{businessCategory}</p>
                </div>
                {uploadedPhotoUrl && (
                  <div>
                    <Label className="text-muted-foreground">Business Profile Photo</Label>
                    <div className="mt-2">
                      <img
                        src={uploadedPhotoUrl}
                        alt="Business profile"
                        className="w-24 h-24 rounded-lg object-cover border border-border"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <Label className="text-muted-foreground">Wallet Addresses ({walletAddresses.length})</Label>
                  <div className="space-y-2 mt-2">
                    {walletAddresses.map((wallet) => (
                      <p key={wallet.id} className="font-mono text-sm p-2 bg-muted rounded">
                        {wallet.paymentWalletAddress}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="flex justify-between pt-4">
              <Button
                variant="outline"
                onClick={handleBack}
              >
                {currentStep === "location" ? "Back to Dashboard" : "Back"}
              </Button>
              {currentStep !== "review" ? (
                <Button onClick={handleNext}>
                  Continue
                </Button>
              ) : (
                <Button
                  onClick={handleActivate}
                  disabled={activateMutation.isPending}
                >
                  {activateMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Activating...
                    </>
                  ) : (
                    "Activate Business"
                  )}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

