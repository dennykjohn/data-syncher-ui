import { useMemo, useState } from "react";

import { Flex } from "@chakra-ui/react";

import { format } from "date-fns";
import { useOutletContext } from "react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import LoadingSpinner from "@/components/shared/Spinner";
import { VIEW_CONFIG } from "@/constants/view-config";
import useFetchTableStatus from "@/queryOptions/connector/schema/useFetchTableStatus";
import useFetchConnectorUsageById from "@/queryOptions/connector/useFetchConnectorUsage";
import { type Connector } from "@/types/connectors";

import UsageSelector from "./UsageSelector";
import { Chart, useChart } from "@chakra-ui/charts";

const USAGE_SERIES = [
  { name: "New Records", color: "purple.300" },
  { name: "Modified Records", color: "orange.400" },
  { name: "Deleted Records", color: "red.500" },
];

const CHART_HEIGHT = "420px";

/** Next 1/2/5/10 ceiling so the axis only steps when the peak outgrows it. */
const nextAxisMax = (value: number) => {
  if (value <= 0) return 4;
  const padded = value * 1.15;
  const magnitude = 10 ** Math.floor(Math.log10(padded));
  const normalized = padded / magnitude;
  const step =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
};

const toUsageRows = (
  labels: string[] | undefined,
  newRecords: number[] | undefined,
  modifiedRecords: number[] | undefined,
  deletedRecords: number[] | undefined,
  labelFormat: string,
) =>
  (labels ?? []).map((label, index) => ({
    month: format(new Date(label), labelFormat),
    "New Records": Number(newRecords?.[index] ?? 0),
    "Modified Records": Number(modifiedRecords?.[index] ?? 0),
    "Deleted Records": Number(deletedRecords?.[index] ?? 0),
  }));

const Usage = () => {
  const context = useOutletContext<Connector>();
  const [selectedRange, setSelectedRange] = useState<string[]>([
    "current-month",
  ]);
  const { data: tableStatus } = useFetchTableStatus(context.connection_id);
  const loadInProgress = (tableStatus?.tables ?? []).some(
    (table) => table.status === "in_progress",
  );
  const { data, isLoading } = useFetchConnectorUsageById(
    context.connection_id,
    loadInProgress ? 8000 : false,
  );

  const isDaily = selectedRange[0] === "current-month";
  const chartRows = useMemo(
    () =>
      isDaily
        ? toUsageRows(
            data?.daily_labels,
            data?.new_rec_values_daily,
            data?.mod_rec_values_daily,
            data?.del_rec_values_daily,
            "dd",
          )
        : toUsageRows(
            data?.monthly_labels,
            data?.new_rec_values_monthly,
            data?.mod_rec_values_monthly,
            data?.del_rec_values_monthly,
            "MMM yyyy",
          ),
    [data, isDaily],
  );

  const peak = useMemo(() => {
    let max = 0;
    for (const row of chartRows) {
      max = Math.max(
        max,
        row["New Records"],
        row["Modified Records"],
        row["Deleted Records"],
      );
    }
    return max;
  }, [chartRows]);

  const scope = `${context.connection_id}:${isDaily}`;
  const neededAxisMax = nextAxisMax(peak);
  const [axisState, setAxisState] = useState({
    scope,
    max: neededAxisMax,
  });
  if (axisState.scope !== scope) {
    setAxisState({ scope, max: neededAxisMax });
  } else if (neededAxisMax > axisState.max) {
    setAxisState({ scope, max: neededAxisMax });
  }
  const yMax =
    axisState.scope === scope
      ? Math.max(axisState.max, neededAxisMax)
      : neededAxisMax;
  const yDomain = useMemo<[number, number]>(() => [0, yMax], [yMax]);

  const chart = useChart({
    data: chartRows,
    series: USAGE_SERIES,
  });

  if (isLoading) {
    return <LoadingSpinner />;
  }

  return (
    <Flex
      flexDirection="column"
      gap={VIEW_CONFIG.pageGap}
      minW="2xl"
      w="100%"
      flex="1 1 auto"
      minH="0"
    >
      <Flex justifyContent="flex-end" w="100%">
        <UsageSelector
          selectedRange={selectedRange}
          setSelectedRange={setSelectedRange}
        />
      </Flex>
      {/* container that fills remaining space at the bottom of the page */}
      <Flex h={CHART_HEIGHT} minH={CHART_HEIGHT} minW="0" w="100%">
        <Chart.Root
          chart={chart}
          h={CHART_HEIGHT}
          w="100%"
          css={{ aspectRatio: "auto" }}
        >
          <BarChart
            data={chart.data}
            margin={{ top: 20, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              stroke={chart.color("border.muted")}
              vertical={false}
            />
            <XAxis
              axisLine={false}
              tickLine={false}
              dataKey={chart.key("month")}
              tickFormatter={(value) => value.slice(0, 3)}
            />
            <YAxis
              width={72}
              domain={yDomain}
              allowDataOverflow
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              stroke={chart.color("border")}
            />
            <Tooltip
              cursor={{ fill: chart.color("bg.muted") }}
              animationDuration={0}
              content={<Chart.Tooltip />}
            />
            <Legend content={<Chart.Legend />} />
            {chart.series.map((item) => (
              <Bar
                isAnimationActive={false}
                key={item.name}
                dataKey={chart.key(item.name)}
                fill={chart.color(item.color)}
                stroke={chart.color(item.color)}
                stackId={item.stackId}
              >
                <LabelList
                  dataKey={chart.key(item.name)}
                  position="top"
                  style={{ fontWeight: "600", fill: chart.color("fg") }}
                />
              </Bar>
            ))}
          </BarChart>
        </Chart.Root>
      </Flex>
    </Flex>
  );
};

export default Usage;
