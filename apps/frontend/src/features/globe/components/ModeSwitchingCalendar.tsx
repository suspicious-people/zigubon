"use client";

import { useState } from "react";
import { setMonth, setYear } from "date-fns";
import { Calendar } from "@/components/ui/form/calendar";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/action/button";

type CalendarMode = "days" | "months" | "years";

export function ModeSwitchingCalendar({
  date,
  setDate,
}: {
  date: Date;
  setDate: (d: Date) => void;
}) {
  const [mode, setMode] = useState<CalendarMode>("days");
  const [currentDate, setCurrentDate] = useState<Date>(date);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const startYear = Math.floor(year / 10) * 10;
  const years = Array.from({ length: 12 }, (_, i) => startYear - 1 + i);

  const handleMonthSelect = (m: number) => {
    setCurrentDate(setMonth(currentDate, m));
    setMode("days");
  };

  const handleYearSelect = (y: number) => {
    setCurrentDate(setYear(currentDate, y));
    setMode("months");
  };

  if (mode === "months") {
    return (
      <div className="relative w-[280px] rounded-lg border border-white/24 bg-card p-3 text-card-foreground shadow-sm">
        <div className="flex justify-between items-center mb-4 px-1">
          <Button
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={() => setCurrentDate(setYear(currentDate, year - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div
            className="font-medium text-sm cursor-pointer hover:bg-accent px-2 py-1 rounded transition-colors"
            onClick={() => setMode("years")}
          >
            {year}
          </div>
          <Button
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={() => setCurrentDate(setYear(currentDate, year + 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 12 }).map((_, i) => (
            <Button
              key={i}
              variant={month === i ? "default" : "outline"}
              className="h-10"
              onClick={() => handleMonthSelect(i)}
            >
              {i + 1}월
            </Button>
          ))}
        </div>
      </div>
    );
  }

  if (mode === "years") {
    return (
      <div className="relative w-[280px] rounded-lg border border-white/24 bg-card p-3 text-card-foreground shadow-sm">
        <div className="flex justify-between items-center mb-4 px-1">
          <Button
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={() => setCurrentDate(setYear(currentDate, startYear - 10))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="font-medium text-sm">
            {startYear} - {startYear + 9}
          </div>
          <Button
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={() => setCurrentDate(setYear(currentDate, startYear + 10))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {years.map((y) => (
            <Button
              key={y}
              variant={year === y ? "default" : "outline"}
              className={`h-10 ${y < startYear || y > startYear + 9 ? "opacity-50" : ""}`}
              onClick={() => handleYearSelect(y)}
            >
              {y}
            </Button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* We overlay a transparent absolute positioned div over the month caption to hijack the click to change modes */}
      <Calendar
        mode="single"
        selected={date}
        onSelect={(newDate) => {
          if (newDate) {
            setDate(newDate);
            setCurrentDate(newDate);
          }
        }}
        month={currentDate}
        onMonthChange={setCurrentDate}
        className="w-fit rounded-md border border-white/24 bg-card p-3 shadow-sm"
      />
      <div
        className="absolute top-4 left-1/2 -translate-x-1/2 w-28 h-8 z-10 cursor-pointer rounded hover:bg-black/5 dark:hover:bg-white/10"
        onClick={() => setMode("months")}
      />
    </div>
  );
}
