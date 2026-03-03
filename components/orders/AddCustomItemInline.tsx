import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  HiOutlineCheck,
  HiOutlineXMark,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineInformationCircle,
  HiOutlineCamera,
  HiOutlineCloudArrowUp,
} from "react-icons/hi2";
import {
  FiZap,
  FiLoader,
  FiCircle,
  FiDroplet,
  FiPlus,
  FiBox,
  FiPackage,
} from "react-icons/fi";
import { BsCapsule } from "react-icons/bs";
import { RiSyringeLine, RiMedicineBottleLine } from "react-icons/ri";
import { toast } from "sonner";
import { normalizeGSTRate } from "@/utils/gst-utils";
import { apiClient } from "@/lib/api/client";
import {
  SaltSuggestionService,
  SuggestedSalt,
} from "@/lib/salt-intelligence/salt-suggestion-service";
import { SaltOCRService } from "@/lib/salt-intelligence/ocr-service";
import { useAuthStore } from "@/lib/store/auth-store";
import ImageCropper from "@/components/camera/ImageCropper";
import { AnimatePresence } from "framer-motion";
import { medicineCacheService } from "@/lib/cache/medicineCacheService";

interface SaltEntry {
  id: string;
  name: string;
  strengthValue: number | null;
  strengthUnit: string | null;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

interface AddCustomItemInlineProps {
  onAdd: (item: any) => void;
  onCancel: () => void;
  initialName?: string;
  editMode?: boolean;
  drugId?: string;
  initialData?: any;
}

export default function AddCustomItemInline({
  onAdd,
  onCancel,
  initialName = "",
  editMode = false,
  drugId,
  initialData,
}: AddCustomItemInlineProps) {
  const { user, primaryStore } = useAuthStore();
  const storeId = user?.storeUsers?.[0]?.storeId || primaryStore?.id || "";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [duplicateResult, setDuplicateResult] = useState<any>(null);
  const [showCropper, setShowCropper] = useState(false);
  const [rawImage, setRawImage] = useState<string | null>(null);
  const [showOtherFormInput, setShowOtherFormInput] = useState(false);

  const [formData, setFormData] = useState({
    name: initialData?.name || initialName,
    genericName: initialData?.genericName || "",
    manufacturer: initialData?.manufacturer || "",
    form: initialData?.form || "Tablet",
    strength: initialData?.strength || "",
    schedule: initialData?.schedule || "",
    hsnCode: initialData?.hsnCode || "",
    gstRate: initialData?.gstRate || 5,
    defaultUnit: initialData?.defaultUnit || "Strip",
    innerUnit: initialData?.innerUnit || "Tablet",
    requiresPrescription: initialData?.requiresPrescription || false,
    lowStockThreshold: initialData?.lowStockThreshold || 10,
    packSize: initialData?.packSize || 10, // Units per defaultUnit (e.g. 10 tablets per strip)
    secondaryPackSize: initialData?.secondaryPackSize || 10, // Only used if defaultUnit is Box/Carton
    price: initialData?.price || 0,
  });

  const [salts, setSalts] = useState<SaltEntry[]>(
    initialData?.saltLinks?.map((s: any, i: number) => ({
      id: `salt-${i}`,
      name: s.name || s.saltName,
      strengthValue: s.strengthValue,
      strengthUnit: s.strengthUnit,
      confidence: "HIGH",
    })) || [],
  );

  const [suggestions, setSuggestions] = useState<SuggestedSalt[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  const allUnitOptions = [
    "Strip",
    "Tablet",
    "Capsule",
    "Bottle",
    "Box",
    "Carton",
    "Tube",
    "Vial",
    "Sachet",
    "Ampoule",
    "Syringe",
    "Inhaler",
    "Jar",
    "Can",
    "Kit",
    "Packet",
    "Unit",
    "Piece",
    "Patch",
    "Suppository",
    "Pen",
  ];

  const unitOptions = useMemo(() => {
    const form = (formData.form || "").toLowerCase();
    if (form.includes("tablet"))
      return ["Strip", "Tablet", "Box", "Carton", "Bottle", "Jar", "Packet"];
    if (form.includes("capsule"))
      return ["Strip", "Capsule", "Box", "Carton", "Bottle", "Jar", "Packet"];
    if (
      form.includes("syrup") ||
      form.includes("liquid") ||
      form.includes("suspension") ||
      form.includes("solution") ||
      form.includes("drop")
    )
      return ["Bottle", "Box", "Carton"];
    if (
      form.includes("injection") ||
      form.includes("ampoule") ||
      form.includes("vial")
    )
      return ["Vial", "Ampoule", "Syringe", "Box", "Carton"];
    if (
      form.includes("cream") ||
      form.includes("ointment") ||
      form.includes("gel") ||
      form.includes("paste") ||
      form.includes("lotion")
    )
      return ["Tube", "Jar", "Box", "Carton"];
    if (form.includes("spray") || form.includes("inhaler"))
      return ["Inhaler", "Bottle", "Box", "Carton"];
    if (
      form.includes("powder") ||
      form.includes("granule") ||
      form.includes("sachet")
    )
      return ["Sachet", "Bottle", "Box", "Carton", "Packet", "Jar"];
    if (form.includes("patch")) return ["Patch", "Box", "Carton", "Packet"];
    if (form.includes("suppository"))
      return ["Suppository", "Strip", "Box", "Carton"];
    if (form.includes("pen")) return ["Pen", "Box", "Carton"];
    return allUnitOptions;
  }, [formData.form]);

  // Automatically correct the default unit if it gets invalidated by form change
  useEffect(() => {
    if (!unitOptions.includes(formData.defaultUnit)) {
      let intellDefault = unitOptions[0];
      const lowerForm = (formData.form || "").toLowerCase();
      if (lowerForm.includes("tablet") && unitOptions.includes("Strip"))
        intellDefault = "Strip";
      if (lowerForm.includes("capsule") && unitOptions.includes("Strip"))
        intellDefault = "Strip";
      if (lowerForm.includes("syrup") && unitOptions.includes("Bottle"))
        intellDefault = "Bottle";
      if (lowerForm.includes("injection") && unitOptions.includes("Vial"))
        intellDefault = "Vial";
      if (lowerForm.includes("cream") && unitOptions.includes("Tube"))
        intellDefault = "Tube";

      const isBaseUnitItem = [
        "Tablet",
        "Capsule",
        "Piece",
        "Unit",
        "Ampoule",
        "Vial",
        "Suppository",
        "Patch",
        "Sachet",
        "Injection",
        "Pen",
        "Inhaler",
        "Syringe",
      ].includes(intellDefault);
      const isBulkWrap = ["Box", "Carton", "Pack", "Kit"].includes(
        intellDefault,
      );

      setFormData((p) => ({
        ...p,
        defaultUnit: intellDefault,
        packSize: isBaseUnitItem ? 1 : p.packSize,
        secondaryPackSize: isBulkWrap ? p.secondaryPackSize : 1,
      }));
    }
  }, [unitOptions, formData.defaultUnit, formData.form]);

  const commonForms = [
    { label: "Tablet", icon: <FiCircle className="w-5 h-5" /> },
    { label: "Capsule", icon: <BsCapsule className="w-5 h-5" /> },
    { label: "Syrup", icon: <FiDroplet className="w-5 h-5" /> },
    { label: "Injection", icon: <RiSyringeLine className="w-5 h-5" /> },
    { label: "Cream", icon: <RiMedicineBottleLine className="w-5 h-5" /> },
    { label: "Other", icon: <FiPlus className="w-5 h-5" /> },
  ];

  const otherFormsList = [
    "Drops",
    "Ointment",
    "Gel",
    "Spray",
    "Powder",
    "Inhaler",
    "Lotion",
    "Suspension",
    "Patch",
    "Suppository",
    "Sachet",
    "Vial",
    "Ampoule",
    "Pen",
    "Liquid",
    "Foam",
    "Granules",
    "Pellets",
    "Solution",
  ].sort();

  useEffect(() => {
    const loadSuggestions = async () => {
      if (formData.name && formData.name.length >= 3) {
        setLoadingSuggestions(true);
        try {
          const results = await SaltSuggestionService.suggestSalts(
            formData.name,
          );
          setSuggestions(results);
        } catch (err) {
          setSuggestions([]);
        } finally {
          setLoadingSuggestions(false);
        }
      } else {
        setSuggestions([]);
      }
    };
    const timeoutId = setTimeout(loadSuggestions, 500);
    return () => clearTimeout(timeoutId);
  }, [formData.name]);

  useEffect(() => {
    const checkDuplicate = async () => {
      if (formData.name && formData.name.length >= 3 && !editMode) {
        try {
          const response = await apiClient.post("/drugs/check-duplicate", {
            name: formData.name,
            manufacturer: formData.manufacturer,
            form: formData.form,
            storeId: storeId,
          });
          setDuplicateResult(response.data);
        } catch (err) {
          setDuplicateResult(null);
        }
      }
    };
    const timeoutId = setTimeout(checkDuplicate, 800);
    return () => clearTimeout(timeoutId);
  }, [formData.name, formData.manufacturer, formData.form, editMode]);

  const handleImageScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      setRawImage(e.target?.result as string);
      setShowCropper(true);
    };
    reader.readAsDataURL(file);
  };

  const handleCroppedImage = async (croppedBlob: Blob) => {
    setShowCropper(false);
    setIsScanning(true);
    const toastId = toast.loading("Scanning cropped image for salts...");

    try {
      const file = new File([croppedBlob], "scan.jpg", { type: "image/jpeg" });
      const result = await SaltOCRService.processImage(file);

      if (result.extractedSalts && result.extractedSalts.length > 0) {
        const newSalts: SaltEntry[] = result.extractedSalts.map((s, idx) => ({
          id: `scan-${Date.now()}-${idx}`,
          name: s.name,
          strengthValue: s.strengthValue,
          strengthUnit: s.strengthUnit,
          confidence: s.confidence as any,
        }));
        setSalts((prev) => [...prev, ...newSalts]);
        toast.success(`Found ${newSalts.length} salts from image`, {
          id: toastId,
        });

        // Also update form if detected
        if (result.medicineName && !formData.name)
          setFormData((p) => ({ ...p, name: result.medicineName || "" }));
        if (result.manufacturer && !formData.manufacturer)
          setFormData((p) => ({
            ...p,
            manufacturer: result.manufacturer || "",
          }));
        if (result.form && !formData.form)
          setFormData((p) => ({ ...p, form: result.form || "" }));
      } else {
        toast.error("Could not detect any composition in the cropped area", {
          id: toastId,
        });
      }
    } catch (err: any) {
      toast.error(err.message || "Scan failed", { id: toastId });
    } finally {
      setIsScanning(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const addSalt = (suggestion?: SuggestedSalt) => {
    const newSalt: SaltEntry = {
      id: `salt-${Date.now()}`,
      name: suggestion?.name || "",
      strengthValue: suggestion?.strength || null,
      strengthUnit: suggestion?.unit || null,
      confidence: suggestion?.confidence || "LOW",
    };
    setSalts((prev) => [...prev, newSalt]);
  };

  const removeSalt = (id: string) =>
    setSalts((prev) => prev.filter((s) => s.id !== id));

  const updateSalt = (id: string, updates: Partial<SaltEntry>) => {
    setSalts((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates } : s)),
    );
  };

  const handleNumberInput = (field: string, value: string) => {
    // Strip out non-numeric chars except possible decimals if needed, but here we want integers
    let sanitized = value.replace(/[^0-9]/g, "");
    // Remove leading zeros like 0120 -> 120, but leave '0' if it's solely '0'
    sanitized = sanitized.replace(/^0+(?=\d)/, "");

    if (sanitized === "") {
      setFormData((p) => ({ ...p, [field]: "" }));
      return;
    }

    const num = parseFloat(sanitized);
    if (isNaN(num)) {
      setFormData((p) => ({ ...p, [field]: 0 }));
      return;
    }
    // Ensure no negative values
    setFormData((p) => ({ ...p, [field]: Math.max(0, num) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      const payload = {
        ...formData,
        storeId: storeId,
        gstRate: Number(formData.gstRate),
        saltLinks: salts.map((s) => ({
          name: s.name,
          strengthValue: s.strengthValue,
          strengthUnit: s.strengthUnit,
        })),
        description: "Custom item added via PO",
      };

      const endpoint = editMode ? `/drugs/${drugId}` : `/drugs`;
      const method = editMode ? "put" : "post";

      const response = await (apiClient as any)[method](endpoint, payload);
      const newDrug = response.data || response;

      // Add to local cache immediately for instant search availability
      const compositionText = salts
        .map((s) => `${s.name} ${s.strengthValue || ''}${s.strengthUnit || ''}`)
        .join(', ');

      await medicineCacheService.addCustomMedicine({
        id: newDrug.id,
        name: newDrug.name,
        genericName: formData.genericName || null,
        strength: formData.strength || null,
        form: formData.form || null,
        manufacturerName: formData.manufacturer || null,
        compositionText: compositionText || null,
        primaryBarcode: null,
        packSize: `${formData.packSize} ${formData.defaultUnit}`,
        schedule: formData.schedule || null,
        requiresPrescription: formData.requiresPrescription || false,
        usageCount: 0
      });

      console.log('✅ Custom medicine added to local cache:', newDrug.name);

      onAdd({
        drugId: newDrug.id,
        description: newDrug.name,
        packSize: Number(formData.packSize),
        packUnit: newDrug.defaultUnit || formData.defaultUnit,
        unit: (newDrug.defaultUnit || formData.defaultUnit).toLowerCase(),
        pricePerUnit: Number(formData.price),
        gstPercent: normalizeGSTRate(newDrug.gstRate || formData.gstRate),
        qty: 1,
        discountPercent: 0,
      });

      toast.success(editMode ? "Item updated and synced to cache" : "Item added to catalog and available in search");
    } catch (error: any) {
      toast.error(error.message || "Failed to save item");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBulkMode = ["Box", "Carton", "Pack", "Kit"].includes(
    formData.defaultUnit,
  );

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border-2 border-emerald-100 rounded-xl shadow-lg p-5 space-y-6 animate-in slide-in-from-top-4 duration-300 max-w-5xl mx-auto"
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImageScan}
        className="hidden"
        accept="image/*"
      />

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 shadow-sm border border-emerald-100">
            <FiPackage className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-lg font-bold text-gray-900 leading-none">
              {editMode ? "Edit Drug Details" : "New Master Catalog Entry"}
            </h4>
            <p className="text-xs text-gray-500 mt-1.5 font-medium">
              Standardize your inventory with precise composition and units.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
        >
          <HiOutlineXMark size={24} />
        </button>
      </div>

      {duplicateResult?.exists && (
        <div className="p-4 bg-amber-50 border-l-4 border-amber-500 rounded-lg flex items-start gap-4 animate-in fade-in duration-300 shadow-sm">
          <div className="bg-amber-100 p-2 rounded-lg">
            <HiOutlineInformationCircle className="w-5 h-5 text-amber-600" />
          </div>
          <div className="text-sm text-amber-800">
            <p className="font-bold text-amber-900">
              Possible Duplicate Detected
            </p>
            <p className="mt-1 opacity-90">
              "{duplicateResult.medicine.name}" already exists in your
              inventory. Consider using the search catalog to avoid duplicates.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-12 gap-8">
        {/* Left Side: Drug Information */}
        <div className="col-span-12 lg:col-span-7 space-y-6 border-r border-gray-100 pr-8">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">
                  Medicine Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full px-4 py-2.5 text-base border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-bold text-gray-800 placeholder:text-gray-300"
                  placeholder="e.g. Augmentin 625 Duo"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">
                  Manufacturer
                </label>
                <input
                  type="text"
                  value={formData.manufacturer}
                  onChange={(e) =>
                    setFormData({ ...formData, manufacturer: e.target.value })
                  }
                  className="w-full px-4 py-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                  placeholder="e.g. GSK Pharma"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">
                  HSN Code
                </label>
                <input
                  type="text"
                  value={formData.hsnCode}
                  onChange={(e) =>
                    setFormData({ ...formData, hsnCode: e.target.value })
                  }
                  className="w-full px-4 py-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                  placeholder="3004..."
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">
                Therapeutic Form *
              </label>
              <div className="grid grid-cols-6 gap-2">
                {commonForms.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={() => {
                      if (f.label === "Other") {
                        setShowOtherFormInput(true);
                      } else {
                        setShowOtherFormInput(false);
                        setFormData({ ...formData, form: f.label });
                      }
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border text-[10px] font-bold transition-all ${(formData.form === f.label && !showOtherFormInput) ||
                      (f.label === "Other" && showOtherFormInput)
                      ? "bg-emerald-600 border-emerald-600 text-white shadow-lg shadow-emerald-100 -translate-y-0.5"
                      : "bg-white border-gray-100 text-gray-500 hover:border-emerald-200 hover:bg-emerald-50"
                      }`}
                  >
                    <span
                      className={
                        (formData.form === f.label && !showOtherFormInput) ||
                          (f.label === "Other" && showOtherFormInput)
                          ? "text-white"
                          : "text-emerald-600"
                      }
                    >
                      {f.icon}
                    </span>
                    {f.label}
                  </button>
                ))}
              </div>
              {showOtherFormInput && (
                <div className="mt-3 space-y-3 animate-in slide-in-from-top-2 duration-200">
                  <select
                    className="w-full h-11 px-4 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                    value={
                      otherFormsList.includes(formData.form)
                        ? formData.form
                        : ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "custom") {
                        setFormData({ ...formData, form: "" });
                      } else if (val) {
                        setFormData({ ...formData, form: val });
                      }
                    }}
                  >
                    <option value="">Select specific form...</option>
                    {otherFormsList.map((form) => (
                      <option key={form} value={form}>
                        {form}
                      </option>
                    ))}
                    <option value="custom">-- Custom Form --</option>
                  </select>
                  {!otherFormsList.includes(formData.form) &&
                    formData.form !== "Other" &&
                    formData.form !== "" && (
                      <input
                        className="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-gray-800"
                        placeholder="Type custom form name..."
                        value={formData.form}
                        onChange={(e) =>
                          setFormData({ ...formData, form: e.target.value })
                        }
                        autoFocus
                      />
                    )}
                </div>
              )}
            </div>

            <div className="bg-emerald-50/50 rounded-2xl p-5 border border-emerald-100 space-y-5">
              <div className="flex items-center justify-between">
                <h5 className="text-[10px] font-bold text-emerald-800 uppercase tracking-widest flex items-center gap-2">
                  <FiBox className="w-3 h-3" /> Master Catalog Packaging
                  Defaults
                </h5>
                <div className="bg-emerald-100 px-2 py-0.5 rounded-full text-[9px] font-black text-emerald-700">
                  {["Box", "Carton", "Pack", "Kit"].includes(
                    formData.defaultUnit,
                  )
                    ? "3-LEVEL PACKAGING"
                    : ["Strip", "Bottle", "Tube"].includes(formData.defaultUnit)
                      ? "2-LEVEL PACKAGING"
                      : "BASE UNIT ONLY"}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 mb-1.5 uppercase tracking-tighter">
                    Purchase Unit (What you buy from Supplier)
                  </label>
                  <select
                    value={formData.defaultUnit}
                    onChange={(e) => {
                      const val = e.target.value;
                      const isBaseUnit = [
                        "Tablet",
                        "Capsule",
                        "Piece",
                        "Unit",
                        "Ampoule",
                        "Vial",
                        "Suppository",
                        "Patch",
                        "Sachet",
                        "Injection",
                        "Pen",
                      ].includes(val);
                      setFormData((p) => ({
                        ...p,
                        defaultUnit: val,
                        // Reset sizes to 1 if it's a base unit
                        packSize: isBaseUnit ? 1 : p.packSize,
                        secondaryPackSize: [
                          "Box",
                          "Carton",
                          "Pack",
                          "Kit",
                        ].includes(val)
                          ? p.secondaryPackSize
                          : 1,
                      }));
                    }}
                    className="w-full h-11 px-4 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-sm"
                  >
                    {unitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                {(() => {
                  const form = formData.form?.toLowerCase() || "";

                  const isBulk = ["Box", "Carton", "Pack", "Kit"].includes(
                    formData.defaultUnit,
                  );
                  const isMedium = ["Strip", "Bottle", "Tube"].includes(
                    formData.defaultUnit,
                  );
                  const isBaseUnit = !isBulk && !isMedium;

                  let baseUnitLabel = "Units";
                  if (isBaseUnit) {
                    baseUnitLabel =
                      formData.defaultUnit === "Unit" ||
                        formData.defaultUnit === "Piece"
                        ? "Units"
                        : `${formData.defaultUnit}s`;
                  } else if (
                    form.includes("tablet") ||
                    form.includes("capsule")
                  ) {
                    baseUnitLabel = "Tablets";
                  } else if (
                    form.includes("syrup") ||
                    form.includes("suspension") ||
                    form.includes("solution") ||
                    form.includes("liquid") ||
                    form.includes("drop") ||
                    form.includes("injection")
                  ) {
                    baseUnitLabel = "ML";
                  } else if (
                    form.includes("cream") ||
                    form.includes("ointment") ||
                    form.includes("gel") ||
                    form.includes("powder")
                  ) {
                    baseUnitLabel = "GM";
                  }

                  if (isBaseUnit) {
                    return (
                      <div className="bg-emerald-100/50 p-3 rounded-xl border border-emerald-200">
                        <p className="text-xs text-emerald-800 font-medium">
                          Selected unit is a base unit. No further packaging
                          hierarchy needed.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5 flex-1">
                        <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-tighter leading-tight">
                          {isBulk
                            ? `${formData.defaultUnit} contains how many Strips/Bottles?`
                            : `${formData.defaultUnit} contains how many ${baseUnitLabel}?`}
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={formData.packSize}
                            onChange={(e) =>
                              handleNumberInput("packSize", e.target.value)
                            }
                            className="w-full pl-4 pr-12 h-11 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-sm"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-extrabold text-gray-400 uppercase">
                            {isBulk ? "INNER" : "BASE"}
                          </span>
                        </div>
                      </div>

                      {isBulk && (
                        <div className="space-y-1.5 flex-1 animate-in slide-in-from-right-4 duration-300">
                          <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-tighter leading-tight">
                            Inner Unit contains how many {baseUnitLabel}?
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={formData.secondaryPackSize}
                              onChange={(e) =>
                                handleNumberInput(
                                  "secondaryPackSize",
                                  e.target.value,
                                )
                              }
                              className="w-full pl-4 pr-12 h-11 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-sm"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-extrabold text-gray-400">
                              BASE
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Inventory Calculation Preview */}
              {(() => {
                const form = formData.form?.toLowerCase() || "";
                const isBulk = ["Box", "Carton", "Pack", "Kit"].includes(
                  formData.defaultUnit,
                );
                const isMedium = ["Strip", "Bottle", "Tube"].includes(
                  formData.defaultUnit,
                );
                const isBaseUnit = !isBulk && !isMedium;

                let baseUnitLabel = "Units";
                if (isBaseUnit) {
                  baseUnitLabel =
                    formData.defaultUnit === "Unit" ||
                      formData.defaultUnit === "Piece"
                      ? "Units"
                      : `${formData.defaultUnit}s`;
                } else if (
                  form.includes("tablet") ||
                  form.includes("capsule")
                ) {
                  baseUnitLabel = "Tablets";
                } else if (
                  form.includes("syrup") ||
                  form.includes("suspension") ||
                  form.includes("solution") ||
                  form.includes("liquid") ||
                  form.includes("drop") ||
                  form.includes("injection")
                ) {
                  baseUnitLabel = "ML";
                } else if (
                  form.includes("cream") ||
                  form.includes("ointment") ||
                  form.includes("gel") ||
                  form.includes("powder")
                ) {
                  baseUnitLabel = "GM";
                }

                return (
                  <div className="bg-emerald-100/30 p-4 rounded-2xl border border-emerald-200/50 mt-2">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-[10px] font-black text-emerald-800 uppercase tracking-widest">
                        Inventory Calculation
                      </span>
                      <span className="text-[10px] font-bold text-emerald-600 bg-white px-2 py-0.5 rounded-lg border border-emerald-100 shadow-sm uppercase">
                        Total:{" "}
                        {isBaseUnit
                          ? 1
                          : formData.packSize *
                          (isBulk ? formData.secondaryPackSize : 1)}{" "}
                        {baseUnitLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                      <span className="bg-white w-6 h-6 flex items-center justify-center rounded-lg shadow-sm border border-emerald-50 text-[10px]">
                        1
                      </span>
                      <span>{formData.defaultUnit}</span>
                      {!isBaseUnit && (
                        <>
                          <HiOutlineCheck className="w-3 h-3 text-emerald-400" />
                          <span>{formData.packSize || 0}</span>
                          <span className="text-[10px] text-emerald-500 font-medium">
                            x
                          </span>
                          <span>{isBulk ? "Inner Units" : baseUnitLabel}</span>
                        </>
                      )}
                      {isBulk && (
                        <>
                          <HiOutlineCheck className="w-3 h-3 text-emerald-400 ml-1" />
                          <span>{formData.secondaryPackSize || 0}</span>
                          <span className="text-[10px] text-emerald-500 font-medium">
                            {baseUnitLabel}/Unit
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* Right Side: Composition & Pricing */}
        <div className="col-span-12 lg:col-span-5 space-y-6">
          {/* Composition Section */}
          <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Molecular Composition
              </h5>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[10px] font-bold text-blue-600 hover:bg-blue-50 px-2 py-1 rounded-lg flex items-center gap-1 transition-all"
                >
                  <HiOutlineCamera /> Scan Image
                </button>
                <button
                  type="button"
                  onClick={() => addSalt()}
                  className="text-[10px] font-bold text-emerald-600 hover:bg-emerald-50 px-2 py-1 rounded-lg flex items-center gap-1 transition-all"
                >
                  <HiOutlinePlus /> Add Manually
                </button>
              </div>
            </div>

            <div className="space-y-3 max-h-[280px] overflow-y-auto px-1 custom-scrollbar">
              {salts.length === 0 &&
                !loadingSuggestions &&
                suggestions.length === 0 && (
                  <div className="text-center py-8 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                    <HiOutlineCloudArrowUp className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-xs text-gray-400 font-medium">
                      No salts detected.
                    </p>
                    <p className="text-[10px] text-gray-400">
                      Type name or upload image to extract composition.
                    </p>
                  </div>
                )}

              {salts.map((salt) => (
                <div
                  key={salt.id}
                  className="group relative bg-gray-50/50 p-3 rounded-xl border border-gray-100 hover:border-emerald-200 transition-all animate-in fade-in slide-in-from-right-2"
                >
                  <div className="grid grid-cols-12 gap-3 items-end">
                    <div className="col-span-12">
                      <input
                        type="text"
                        value={salt.name}
                        onChange={(e) =>
                          updateSalt(salt.id, { name: e.target.value })
                        }
                        className="w-full bg-transparent text-xs font-bold text-gray-800 placeholder:text-gray-300 outline-none"
                        placeholder="Salt name (e.g. Paracetamol)"
                      />
                    </div>
                    <div className="col-span-7">
                      <label className="block text-[8px] text-gray-400 font-bold mb-1">
                        Strength
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={salt.strengthValue || ""}
                        onChange={(e) =>
                          updateSalt(salt.id, {
                            strengthValue: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="w-full px-2 py-1.5 text-[11px] border border-gray-200 rounded-lg focus:ring-1 focus:ring-emerald-500 outline-none bg-white"
                        placeholder="500"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[8px] text-gray-400 font-bold mb-1">
                        Unit
                      </label>
                      <select
                        value={salt.strengthUnit || "mg"}
                        onChange={(e) =>
                          updateSalt(salt.id, { strengthUnit: e.target.value })
                        }
                        className="w-full px-1 py-1.5 text-[11px] border border-gray-200 rounded-lg focus:ring-1 focus:ring-emerald-500 outline-none bg-white font-medium"
                      >
                        <option value="mg">mg</option>
                        <option value="mcg">mcg</option>
                        <option value="g">g</option>
                        <option value="ml">ml</option>
                        <option value="IU">IU</option>
                        <option value="%">%</option>
                        <option value="w/v">w/v</option>
                        <option value="w/w">w/w</option>
                      </select>
                    </div>
                    <div className="col-span-2 pb-1">
                      <button
                        type="button"
                        onClick={() => removeSalt(salt.id)}
                        className="w-full aspect-square flex items-center justify-center text-gray-300 hover:text-red-500 transition-colors"
                      >
                        <HiOutlineTrash size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {/* Smart Recommendations */}
              {loadingSuggestions ? (
                <div className="flex items-center justify-center py-4 bg-emerald-50/30 rounded-xl gap-3">
                  <FiLoader className="w-4 h-4 animate-spin text-emerald-600" />
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest">
                    AI Composition Scan...
                  </span>
                </div>
              ) : (
                suggestions.length > 0 && (
                  <div className="pt-2 border-t border-gray-100">
                    <p className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                      <FiZap className="fill-emerald-600" /> Predicted Molecules
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {suggestions.slice(0, 4).map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => addSalt(s)}
                          className="px-3 py-1.5 bg-emerald-50 border border-emerald-100 rounded-lg text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 hover:shadow-sm transition-all flex items-center gap-1.5"
                        >
                          <FiPlus size={10} /> {s.name} {s.strength}
                          {s.unit}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Pricing & Control */}
          <div className="bg-emerald-600 rounded-2xl p-6 shadow-xl shadow-emerald-100 text-white space-y-5">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2 rounded-lg">
                <FiZap className="w-4 h-4" />
              </div>
              <h5 className="text-[10px] font-bold uppercase tracking-widest">
                Economic Control
              </h5>
            </div>

            <div className="grid grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="block text-[10px] font-bold opacity-80 uppercase tracking-widest">
                  Est. Purchase Rate (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold opacity-60">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={formData.price}
                    onChange={(e) => handleNumberInput("price", e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "-" || e.key === "e") e.preventDefault();
                    }}
                    className="w-full pl-7 pr-3 py-3 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl outline-none font-bold text-lg transition-all focus:bg-white text-white focus:text-emerald-900"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-bold opacity-80 uppercase tracking-widest">
                  Gst Rate
                </label>
                <select
                  value={formData.gstRate}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      gstRate: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-3.5 bg-white/10 border border-white/20 rounded-xl outline-none font-bold text-sm transition-all text-white focus:bg-white focus:text-emerald-900"
                >
                  {[0, 5, 12, 18, 28].map((g) => (
                    <option key={g} value={g} className="text-gray-900">
                      {g}% GST
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-5 pt-2">
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold opacity-80 uppercase tracking-widest">
                  Low Stock Level
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.lowStockThreshold}
                  onChange={(e) =>
                    handleNumberInput("lowStockThreshold", e.target.value)
                  }
                  onKeyDown={(e) => {
                    if (e.key === "-" || e.key === "e") e.preventDefault();
                  }}
                  className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-xl outline-none font-bold text-sm text-white focus:bg-white focus:text-emerald-900 transition-all"
                />
              </div>
              <div className="flex items-center gap-3 pt-4">
                <button
                  type="button"
                  onClick={() =>
                    setFormData((p) => ({
                      ...p,
                      requiresPrescription: !p.requiresPrescription,
                    }))
                  }
                  className={`w-10 h-6 rounded-full p-1 transition-all flex items-center ${formData.requiresPrescription ? "bg-white" : "bg-white/20"}`}
                >
                  <div
                    className={`w-4 h-4 rounded-full transition-all ${formData.requiresPrescription ? "translate-x-4 bg-emerald-600" : "translate-x-0 bg-white"}`}
                  />
                </button>
                <span className="text-[10px] font-bold uppercase tracking-widest opacity-90">
                  Rx Only
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-6 border-t border-gray-100">
        <button
          type="button"
          onClick={onCancel}
          className="px-8 py-3 text-xs font-bold text-gray-500 hover:bg-gray-50 rounded-xl transition-all uppercase tracking-widest"
        >
          Discard Change
        </button>
        <button
          type="submit"
          disabled={isSubmitting || isScanning}
          className="px-12 py-3 bg-emerald-700 text-white text-xs font-extrabold rounded-xl hover:bg-emerald-800 shadow-xl shadow-emerald-100 flex items-center gap-3 transition-all uppercase tracking-widest disabled:opacity-50"
        >
          {isSubmitting ? (
            <FiLoader className="animate-spin" />
          ) : (
            <HiOutlineCheck size={18} />
          )}
          {editMode ? "Update Master Record" : "Commit to Catalog"}
        </button>
      </div>
      {showCropper && rawImage && (
        <ImageCropper
          imageSrc={rawImage}
          onCancel={() => setShowCropper(false)}
          onCropComplete={handleCroppedImage}
        />
      )}
    </form>
  );
}
