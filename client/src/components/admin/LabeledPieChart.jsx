/* eslint-disable react/prop-types */
import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export default function LabeledPieChart({ data, dataKey, height = 280, tooltipFormatter }) {
    const [size, setSize] = useState({ width: 320, height });
    const slices = data.filter((item) => Number(item[dataKey]) > 0);
    const total = slices.reduce((sum, item) => sum + Number(item[dataKey]), 0);
    const labelOffset = 12;
    // Maximize the circle using the actual slice angles and available card space.
    // Reserve only the room each outside label needs, rather than fixed side gutters.
    let radius = Math.min(size.width / 2 - 8, size.height / 2 - 8);
    let cumulative = 0;
    for (const item of slices) {
        const fraction = Number(item[dataKey]) / total;
        const angle = (cumulative + fraction / 2) * Math.PI * 2;
        const horizontal = Math.abs(Math.cos(angle));
        const vertical = Math.abs(Math.sin(angle));
        const labelWidth = Math.max(String(item.name).length * 7, 32);
        if (horizontal > 0.001) radius = Math.min(radius, (size.width / 2 - labelWidth - 8) / horizontal - labelOffset);
        if (vertical > 0.001) radius = Math.min(radius, (size.height / 2 - 24) / vertical - labelOffset);
        cumulative += fraction;
    }
    const label = ({ x, y, name, percent, textAnchor, payload }) => (
        <text x={x} y={y} textAnchor={textAnchor} fill={payload.color} fontSize={12} fontWeight={600}>
            <tspan x={x} dy="-0.2em">{name}</tspan>
            <tspan x={x} dy="1.2em">{`${(percent * 100).toFixed(0)}%`}</tspan>
        </text>
    );
    label.offsetRadius = labelOffset;

    return (
        <div className="relative min-w-0 flex-1" style={{ minHeight: height }}>
        <ResponsiveContainer width="100%" height="100%" style={{ position: "absolute", inset: 0 }} onResize={(width, nextHeight) => setSize({ width, height: nextHeight })}>
            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                <Pie
                    data={slices}
                    dataKey={dataKey}
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={Math.max(24, radius)}
                    paddingAngle={0}
                    isAnimationActive={false}
                    labelLine={{ stroke: "#8693A0", strokeWidth: 1 }}
                    label={label}
                >
                    {slices.map((item) => <Cell key={item.name} fill={item.color} />)}
                </Pie>
                <Tooltip formatter={tooltipFormatter} />
            </PieChart>
        </ResponsiveContainer>
        </div>
    );
}
