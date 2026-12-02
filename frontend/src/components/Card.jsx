// src/components/Card.jsx
// Standard card container with white, dark, and light surface variants.

import React from "react";

export function Card({
  children,
  variant = "white",
  className = "",
  ...props
}) {
  const baseStyles = "rounded-2xl transition-all";
  const variants = {
    white: "bg-white text-[#1C1B17] shadow-xs border border-[#F0E3D5] p-6",
    dark: "bg-[#1C1B17] text-white shadow-md p-6 border border-[#272520]",
    light: "bg-[#FDF8F2] text-[#1C1B17] border border-[#F0E3D5] p-6",
  };

  const selectedVariant = variants[variant] || variants.white;

  return (
    <div className={`${baseStyles} ${selectedVariant} ${className}`} {...props}>
      {children}
    </div>
  );
}
