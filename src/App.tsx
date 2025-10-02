import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Button } from './components/ui/button';
import { Slider } from './components/ui/slider';
import { Card } from './components/ui/card';
import { Switch } from './components/ui/switch';
import { Shuffle, Download, Square, Circle } from 'lucide-react';

interface PatternSquare {
  grayscale: number; // 0-100 representing percentage of black
  isVisible: boolean; // whether this square should be rendered (for organic shapes)
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gridSize, setGridSize] = useState([8]);
  const [pattern, setPattern] = useState<PatternSquare[][]>([]);
  const [organicShape, setOrganicShape] = useState(false);
  const [edgeRoughness, setEdgeRoughness] = useState([50]); // 0-100, controls edge smoothness
  const [horizontalPosition, setHorizontalPosition] = useState([50]); // 0-100, center position
  const [verticalPosition, setVerticalPosition] = useState([50]); // 0-100, center position
  const [shapeSize, setShapeSize] = useState([50]); // 0-100, controls shape size
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 }); // Offset from click position to shape center
  const [maskSeed, setMaskSeed] = useState(Math.random()); // Seed for consistent mask generation
  const canvasSize = 400; // Fixed canvas size for display

  // Simple seeded random number generator
  const seededRandom = useCallback((seed: number) => {
    let value = seed;
    return () => {
      value = (value * 9301 + 49297) % 233280;
      return value / 233280;
    };
  }, []);

  // Generate organic shape mask
  const generateOrganicMask = useCallback((size: number, roughness: number, horizPos: number, vertPos: number, seed: number, sizePercent: number): boolean[][] => {
    const random = seededRandom(seed);
    const mask: boolean[][] = [];
    // Convert position from 0-100 to actual grid position (allowing outside the grid)
    const centerX = (horizPos / 100) * size;
    const centerY = (vertPos / 100) * size;
    // Convert size from 0-100 to radius multiplier (10% to 200% of default)
    const sizeMultiplier = 0.1 + (sizePercent / 100) * 1.9;
    const baseRadius = Math.min(size * 0.35, size / 2 - 1) * sizeMultiplier;

    // Create noise-based edge variation
    const roughnessScale = (roughness / 100) * 2; // Convert to 0-2 range

    // For larger grids (22+), use more blob-like generation with multiple noise frequencies
    const useBlobMode = size >= 22;

    for (let row = 0; row < size; row++) {
      mask[row] = [];
      for (let col = 0; col < size; col++) {
        const dx = col - centerX;
        const dy = row - centerY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx);

        let totalNoise = 0;

        if (useBlobMode) {
          // Multi-frequency noise for blob-like shapes
          const freq1 = 2.5 + random() * 1.5; // Base frequency
          const freq2 = 4.0 + random() * 2.0; // Higher frequency
          const freq3 = 6.5 + random() * 2.5; // Detail frequency

          // Multiple sine/cosine waves at different frequencies for organic blob shape
          const noise1 = Math.sin(angle * freq1 + random() * Math.PI * 2) * roughnessScale * 0.8;
          const noise2 = Math.cos(angle * freq2 + random() * Math.PI * 2) * roughnessScale * 0.6;
          const noise3 = Math.sin(angle * freq3 + random() * Math.PI * 2) * roughnessScale * 0.4;

          // Add some radial variation for more organic feel
          const radialNoise = Math.sin(distance * 0.5 + random() * Math.PI) * roughnessScale * 0.3;

          totalNoise = noise1 + noise2 + noise3 + radialNoise;
        } else {
          // Original circular-based generation for smaller grids
          const noise1 = Math.sin(angle * 3 + random() * Math.PI) * roughnessScale;
          const noise2 = Math.cos(angle * 5 + random() * Math.PI) * roughnessScale * 0.5;
          totalNoise = noise1 + noise2;
        }

        const adjustedRadius = baseRadius + totalNoise;
        mask[row][col] = distance <= adjustedRadius;
      }
    }

    // Ensure at least 50% of squares are visible
    const totalSquares = size * size;
    const visibleSquares = mask.flat().filter(Boolean).length;

    if (visibleSquares < totalSquares * 0.5) {
      // If less than 50% visible, expand the shape slightly
      const expansionRadius = baseRadius * 1.2;
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          const dx = col - centerX;
          const dy = row - centerY;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance <= expansionRadius) {
            mask[row][col] = true;
          }
        }
      }
    }

    return mask;
  }, [seededRandom]);

  // Generate random pattern
  const generateRandomPattern = useCallback(() => {
    const size = gridSize[0];
    const newPattern: PatternSquare[][] = [];
    // Generate new seed for new pattern
    setMaskSeed(Math.random());
    const mask = organicShape ? generateOrganicMask(size, edgeRoughness[0], horizontalPosition[0], verticalPosition[0], maskSeed, shapeSize[0]) : null;
    
    for (let row = 0; row < size; row++) {
      newPattern[row] = [];
      for (let col = 0; col < size; col++) {
        const isVisible = organicShape ? (mask?.[row]?.[col] ?? true) : true;
        newPattern[row][col] = {
          grayscale: Math.floor(Math.random() * 101), // 0-100
          isVisible
        };
      }
    }
    
    setPattern(newPattern);
  }, [gridSize, organicShape, edgeRoughness, horizontalPosition, verticalPosition, generateOrganicMask]);

  // Draw pattern on canvas
  const drawPattern = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || pattern.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = gridSize[0];
    const squareSize = canvasSize / size;

    // Verify pattern dimensions match current grid size
    if (pattern.length !== size || !pattern[0] || pattern[0].length !== size) {
      return; // Wait for pattern to be properly initialized
    }

    // Clear canvas with transparent background
    ctx.clearRect(0, 0, canvasSize, canvasSize);

    // Draw each square
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        // Add bounds checking
        if (!pattern[row] || !pattern[row][col]) continue;
        
        const square = pattern[row][col];
        
        // Skip invisible squares (for organic shapes)
        if (!square.isVisible) continue;
        
        const x = col * squareSize;
        const y = row * squareSize;

        // Convert grayscale percentage to RGB value
        const grayValue = Math.floor(255 * (1 - square.grayscale / 100));
        ctx.fillStyle = `rgba(${grayValue}, ${grayValue}, ${grayValue}, 1)`;
        
        ctx.fillRect(x, y, squareSize, squareSize);
        
        // Add subtle border for visibility
        ctx.strokeStyle = 'rgba(200, 200, 200, 0.3)';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(x, y, squareSize, squareSize);
      }
    }
  }, [pattern, gridSize, canvasSize]);

  // Export pattern as PNG
  const exportPattern = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || pattern.length === 0) return;

    const size = gridSize[0];
    
    // Verify pattern dimensions match current grid size
    if (pattern.length !== size || !pattern[0] || pattern[0].length !== size) {
      console.warn('Pattern not properly initialized for export');
      return;
    }

    // Create a new canvas for export at higher resolution
    const exportCanvas = document.createElement('canvas');
    const exportSize = 1024; // High resolution export
    exportCanvas.width = exportSize;
    exportCanvas.height = exportSize;
    
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    const squareSize = exportSize / size;

    // Clear canvas with transparent background
    ctx.clearRect(0, 0, exportSize, exportSize);

    // Draw each square at high resolution
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        // Add bounds checking
        if (!pattern[row] || !pattern[row][col]) continue;
        
        const square = pattern[row][col];
        
        // Skip invisible squares (for organic shapes)
        if (!square.isVisible) continue;
        
        const x = col * squareSize;
        const y = row * squareSize;

        // Convert grayscale percentage to RGB value
        const grayValue = Math.floor(255 * (1 - square.grayscale / 100));
        ctx.fillStyle = `rgba(${grayValue}, ${grayValue}, ${grayValue}, 1)`;
        
        ctx.fillRect(x, y, squareSize, squareSize);
      }
    }

    // Convert to blob and download
    exportCanvas.toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `pattern-${size}x${size}-${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    }, 'image/png');
  }, [pattern, gridSize]);

  // Initialize with random pattern when grid size or shape mode changes
  useEffect(() => {
    generateRandomPattern();
  }, [gridSize[0], organicShape, edgeRoughness[0]]); // Regenerate when shape settings change (not position)

  // Update mask when position or size changes without regenerating grayscale values
  useEffect(() => {
    if (!organicShape || pattern.length === 0) return;

    const size = gridSize[0];
    const mask = generateOrganicMask(size, edgeRoughness[0], horizontalPosition[0], verticalPosition[0], maskSeed, shapeSize[0]);

    setPattern(prevPattern => {
      const newPattern = prevPattern.map((row, rowIndex) =>
        row.map((square, colIndex) => ({
          ...square,
          isVisible: mask?.[rowIndex]?.[colIndex] ?? true
        }))
      );
      return newPattern;
    });
  }, [horizontalPosition[0], verticalPosition[0], shapeSize[0], organicShape, gridSize, edgeRoughness, maskSeed, generateOrganicMask]);

  // Redraw canvas when pattern changes
  useEffect(() => {
    if (pattern.length > 0) {
      drawPattern();
    }
  }, [pattern, drawPattern]);

  // Handle mouse down on canvas to start dragging
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!organicShape) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Calculate offset from click position to current shape center
    const currentCenterX = (horizontalPosition[0] / 100) * canvasSize;
    const currentCenterY = (verticalPosition[0] / 100) * canvasSize;

    setDragOffset({
      x: currentCenterX - clickX,
      y: currentCenterY - clickY
    });
    setIsDragging(true);
  }, [organicShape, horizontalPosition, verticalPosition, canvasSize]);

  // Handle mouse move to update position while dragging
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging || !organicShape) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Apply offset to maintain relative position from click
    const newCenterX = mouseX + dragOffset.x;
    const newCenterY = mouseY + dragOffset.y;

    // Convert pixel coordinates to percentage (0-100)
    const horizPercent = Math.max(0, Math.min(100, (newCenterX / canvasSize) * 100));
    const vertPercent = Math.max(0, Math.min(100, (newCenterY / canvasSize) * 100));

    setHorizontalPosition([Math.round(horizPercent)]);
    setVerticalPosition([Math.round(vertPercent)]);
  }, [isDragging, organicShape, canvasSize, dragOffset]);

  // Handle mouse up to stop dragging
  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Handle mouse leave to stop dragging
  const handleMouseLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="mb-4">Pattern Generator</h1>
          <p className="text-gray-600">
            Create random grayscale patterns and export them as transparent PNG files
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 items-start">
          {/* Canvas Display */}
          <Card className="p-6">
            <div className="flex justify-center">
              <div className="border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm">
                <canvas
                  ref={canvasRef}
                  width={canvasSize}
                  height={canvasSize}
                  className="block bg-transparent"
                  style={{
                    width: canvasSize,
                    height: canvasSize,
                    imageRendering: 'pixelated',
                    cursor: organicShape ? (isDragging ? 'grabbing' : 'grab') : 'default'
                  }}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseLeave}
                />
              </div>
            </div>
          </Card>

          {/* Controls */}
          <Card className="p-6 space-y-6">
            <div>
              <h3 className="mb-4">Controls</h3>
              
              {/* Grid Size Control */}
              <div className="space-y-1 mb-4">
                <div className="flex justify-between items-center mb-2">
                  <label className="text-sm font-medium">Grid Size</label>
                  <span className="text-sm text-gray-500">{gridSize[0]}×{gridSize[0]}</span>
                </div>
                <Slider
                  value={gridSize}
                  onValueChange={setGridSize}
                  min={1}
                  max={64}
                  step={1}
                  className="w-full"
                />
              </div>

              {/* Shape Mode Toggle */}
              <div className="space-y-3 mb-4">
                <div className="flex items-center space-x-3">
                  <Switch
                    checked={organicShape}
                    onCheckedChange={setOrganicShape}
                  />
                  <span className="text-sm font-medium">Organic Shape</span>
                </div>
              </div>

              {/* Edge Roughness Control - Only shown when organic shape is enabled */}
              {organicShape && (
                <>
                  <div className="space-y-1 mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-sm font-medium">Edge Roughness</label>
                      <span className="text-sm text-gray-500">{edgeRoughness[0]}%</span>
                    </div>
                    <Slider
                      value={edgeRoughness}
                      onValueChange={setEdgeRoughness}
                      min={0}
                      max={100}
                      step={1}
                      className="w-full"
                    />
                    <p className="text-xs text-gray-500 pt-2">
                      Controls how smooth (0%) or jagged (100%) the pattern edge appears
                    </p>
                  </div>

                  <div className="space-y-1 mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-sm font-medium">Horizontal Position</label>
                      <span className="text-sm text-gray-500">{horizontalPosition[0]}%</span>
                    </div>
                    <Slider
                      value={horizontalPosition}
                      onValueChange={setHorizontalPosition}
                      min={0}
                      max={100}
                      step={1}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-sm font-medium">Vertical Position</label>
                      <span className="text-sm text-gray-500">{verticalPosition[0]}%</span>
                    </div>
                    <Slider
                      value={verticalPosition}
                      onValueChange={setVerticalPosition}
                      min={0}
                      max={100}
                      step={1}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1 mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-sm font-medium">Shape Size</label>
                      <span className="text-sm text-gray-500">{shapeSize[0]}%</span>
                    </div>
                    <Slider
                      value={shapeSize}
                      onValueChange={setShapeSize}
                      min={0}
                      max={100}
                      step={1}
                      className="w-full"
                    />
                  </div>
                </>
              )}

              {/* Action Buttons */}
              <div className="space-y-3 pt-4">
                <Button 
                  onClick={generateRandomPattern} 
                  className="w-full"
                  variant="outline"
                >
                  <Shuffle className="w-4 h-4 mr-2" />
                  Randomize Pattern
                </Button>
                
                <Button 
                  onClick={exportPattern} 
                  className="w-full"
                  disabled={pattern.length === 0}
                >
                  <Download className="w-4 h-4 mr-2" />
                  Export as PNG
                </Button>
              </div>
            </div>

            {/* Info */}
            <div className="pt-4 border-t border-gray-200">
              <h4 className="text-sm font-medium mb-2">Export Details</h4>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• High resolution: 1024×1024 pixels</li>
                <li>• Transparent background</li>
                <li>• PNG format with alpha channel</li>
                <li>• Random grayscale values (0-100%)</li>
                {organicShape && <li>• Organic shape with controllable edge roughness</li>}
              </ul>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}