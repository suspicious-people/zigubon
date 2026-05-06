"use client";

import { useState } from "react";
import { addMonths, setMonth, setYear } from "date-fns";
import { Calendar, CalendarDayButton } from "@/components/ui/form/calendar";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/action/button";
import {
  clampWeatherDateToRange,
  isWeatherDateInRange,
  isWeatherMonthInRange,
  isWeatherYearInRange,
  isWeatherYearSpanInRange,
  type WeatherDateRange,
} from "@/features/weather/date-range";

type CalendarMode = "days" | "months" | "years";

export function ModeSwitchingCalendar({
  date,
  setDate,
  availableDateRange,
}: {
  date: Date;
  setDate: (d: Date) => void;
  availableDateRange?: WeatherDateRange;
}) {
  const [mode, setMode] = useState<CalendarMode>("days");
  const [currentDate, setCurrentDate] = useState<Date>(date);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const startYear = Math.floor(year / 10) * 10;
  const previousMonth = addMonths(currentDate, -1);
  const nextMonth = addMonths(currentDate, 1);
  const canGoToPreviousMonth = isWeatherMonthInRange(
    previousMonth,
    availableDateRange,
  );
  const canGoToNextMonth = isWeatherMonthInRange(
    nextMonth,
    availableDateRange,
  );
  const canGoToPreviousYear = isWeatherYearInRange(
    year - 1,
    availableDateRange,
  );
  const canGoToNextYear = isWeatherYearInRange(year + 1, availableDateRange);
  const canGoToPreviousDecade = isWeatherYearSpanInRange(
    startYear - 10,
    startYear - 1,
    availableDateRange,
  );
  const canGoToNextDecade = isWeatherYearSpanInRange(
    startYear + 10,
    startYear + 19,
    availableDateRange,
  );

  const years = Array.from({ length: 12 }, (_, i) => startYear - 1 + i);

  const handleMonthSelect = (m: number) => {
    const nextDate = setMonth(currentDate, m);
    if (!isWeatherMonthInRange(nextDate, availableDateRange)) {
      return;
    }

    setCurrentDate(clampWeatherDateToRange(nextDate, availableDateRange));
    setMode("days");
  };

  const handleYearSelect = (y: number) => {
    if (!isWeatherYearInRange(y, availableDateRange)) {
      return;
    }

    setCurrentDate(
      clampWeatherDateToRange(setYear(currentDate, y), availableDateRange),
    );
    setMode("months");
  };

  const handleDateSelect = (newDate: Date) => {
    if (!isWeatherDateInRange(newDate, availableDateRange)) {
      return;
    }

    setDate(newDate);
    setCurrentDate(newDate);
  };

  if (mode === "months") {
    return (
      <div className="relative w-[280px] bg-transparent p-2 text-white/94">
        <div className="mb-4 flex items-center justify-between px-1">
          <Button
            variant="ghost"
            className="h-7 w-7 rounded-sm p-0 text-white/88 hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-30"
            disabled={!canGoToPreviousYear}
            onClick={() => {
              if (!canGoToPreviousYear) return;
              setCurrentDate(
                clampWeatherDateToRange(
                  setYear(currentDate, year - 1),
                  availableDateRange,
                ),
              );
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div
            className="cursor-pointer rounded-sm px-2 py-1 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.05] hover:text-white"
            onClick={() => setMode("years")}
          >
            {year}
          </div>
          <Button
            variant="ghost"
            className="h-7 w-7 rounded-sm p-0 text-white/88 hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-30"
            disabled={!canGoToNextYear}
            onClick={() => {
              if (!canGoToNextYear) return;
              setCurrentDate(
                clampWeatherDateToRange(
                  setYear(currentDate, year + 1),
                  availableDateRange,
                ),
              );
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 12 }).map((_, i) => {
            const isAvailable = isWeatherMonthInRange(
              new Date(year, i, 1),
              availableDateRange,
            );

            return (
              <Button
                key={i}
                variant="ghost"
                disabled={!isAvailable}
                className={`h-10 rounded-sm shadow-none disabled:pointer-events-none disabled:opacity-30 ${
                  month === i
                    ? "bg-transparent font-semibold text-white underline decoration-white/60 underline-offset-4 hover:bg-white/[0.035]"
                    : "text-white/78 hover:bg-white/[0.05] hover:text-white/96"
                }`}
                onClick={() => handleMonthSelect(i)}
              >
                {i + 1}월
              </Button>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === "years") {
    return (
      <div className="relative w-[280px] bg-transparent p-2 text-white/94">
        <div className="mb-4 flex items-center justify-between px-1">
          <Button
            variant="ghost"
            className="h-7 w-7 rounded-sm p-0 text-white/88 hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-30"
            disabled={!canGoToPreviousDecade}
            onClick={() => {
              if (!canGoToPreviousDecade) return;
              setCurrentDate(
                clampWeatherDateToRange(
                  setYear(currentDate, startYear - 10),
                  availableDateRange,
                ),
              );
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-sm font-medium text-white/95">
            {startYear} - {startYear + 9}
          </div>
          <Button
            variant="ghost"
            className="h-7 w-7 rounded-sm p-0 text-white/88 hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-30"
            disabled={!canGoToNextDecade}
            onClick={() => {
              if (!canGoToNextDecade) return;
              setCurrentDate(
                clampWeatherDateToRange(
                  setYear(currentDate, startYear + 10),
                  availableDateRange,
                ),
              );
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {years.map((y) => {
            const isAvailable = isWeatherYearInRange(y, availableDateRange);

            return (
              <Button
                key={y}
                variant="ghost"
                disabled={!isAvailable}
                className={`h-10 rounded-sm shadow-none disabled:pointer-events-none disabled:opacity-30 ${
                  year === y
                    ? "bg-transparent font-semibold text-white underline decoration-white/60 underline-offset-4 hover:bg-white/[0.035]"
                    : "text-white/78 hover:bg-white/[0.05] hover:text-white/96"
                } ${y < startYear || y > startYear + 9 ? "opacity-50" : ""}`}
                onClick={() => handleYearSelect(y)}
              >
                {y}
              </Button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <Button
        type="button"
        variant="ghost"
        className="absolute left-3 top-3 z-20 h-8 w-8 rounded-sm p-0 text-white/88 hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-30"
        disabled={!canGoToPreviousMonth}
        onClick={() => {
          if (!canGoToPreviousMonth) return;
          setCurrentDate(
            clampWeatherDateToRange(previousMonth, availableDateRange),
          );
        }}
        aria-label="이전 달"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="absolute right-3 top-3 z-20 h-8 w-8 rounded-sm p-0 text-white/88 hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-30"
        disabled={!canGoToNextMonth}
        onClick={() => {
          if (!canGoToNextMonth) return;
          setCurrentDate(clampWeatherDateToRange(nextMonth, availableDateRange));
        }}
        aria-label="다음 달"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
      <Calendar
        mode="single"
        selected={date}
        disabled={(day) =>
          day.getMonth() !== currentDate.getMonth() ||
          !isWeatherDateInRange(day, availableDateRange)
        }
        onSelect={(newDate) => {
          if (newDate && isWeatherDateInRange(newDate, availableDateRange)) {
            handleDateSelect(newDate);
          }
        }}
        onDayClick={(newDate) => {
          if (newDate.getMonth() !== currentDate.getMonth()) return;
          if (!isWeatherDateInRange(newDate, availableDateRange)) return;
          handleDateSelect(newDate);
        }}
        month={currentDate}
        onMonthChange={setCurrentDate}
        className="w-fit bg-transparent p-2 text-white/94 shadow-none [--cell-size:--spacing(8)] [&_button]:!rounded-none [&_button]:!bg-transparent [&_button]:!shadow-none [&_button]:text-white/84 [&_button:hover]:!bg-white/[0.05] [&_button:hover]:text-white [&_button[data-selected-single=true]]:!bg-transparent [&_button[data-selected-single=true]]:font-semibold [&_button[data-selected-single=true]]:text-white [&_button[data-selected-single=true]]:underline [&_button[data-selected-single=true]]:decoration-white/75 [&_button[data-selected-single=true]]:underline-offset-4 [&_button[data-selected-single=true]]:hover:!bg-white/[0.05]"
        classNames={{
          caption_label: "text-sm font-medium text-white/95",
          month: "flex w-full flex-col gap-4",
          month_caption:
            "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
          nav: "hidden",
          week: "mt-2 flex w-full",
          weekday:
            "flex-1 select-none rounded-sm text-[0.8rem] font-normal text-white/62",
          today: "rounded-sm bg-transparent text-white/95",
          disabled:
            "pointer-events-none text-white/28 opacity-40 hover:bg-transparent",
        }}
        components={{
          DayButton: (props) => (
            <CalendarDayButton
              {...props}
              onClick={(event) => {
                if (props.modifiers.disabled) {
                  event.preventDefault();
                  return;
                }

                props.onClick?.(event);
                handleDateSelect(props.day.date);
              }}
            />
          ),
        }}
      />
      <div
        className="absolute left-1/2 top-3 h-7 w-24 -translate-x-1/2 cursor-pointer rounded hover:bg-black/5 dark:hover:bg-white/10"
        onClick={() => setMode("months")}
      />
    </div>
  );
}
