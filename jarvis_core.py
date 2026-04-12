"""
J.A.R.V.I.S. TECHNICAL CORE - Main Engine
Production-ready, modular, async-optimized for agentic workflows.
Python 3.12+
"""

import asyncio
import json
import logging
from pathlib import Path
from typing import Any, Dict, Optional
from dataclasses import dataclass, field
from datetime import datetime, timezone


# =============================================================================
# CONFIG CLASS
# =============================================================================
@dataclass
class Config:
    """Centralized configuration management with validation."""
    
    config_path: str = "config.json"
    log_level: str = "DEBUG"
    timeout: int = 30
    retry_attempts: int = 3
    batch_size: int = 100
    
    _config_data: Dict[str, Any] = field(default_factory=dict)
    
    def __post_init__(self):
        self.load_config()
        self._setup_logging()
    
    def load_config(self) -> None:
        """Load configuration from JSON file with fallback defaults."""
        try:
            config_file = Path(self.config_path)
            if config_file.exists():
                with open(config_file, 'r', encoding='utf-8') as f:
                    self._config_data = json.load(f)
                self._apply_config()
                logging.info(f"Configuration loaded from {self.config_path}")
            else:
                logging.warning(f"Config file {self.config_path} not found, using defaults")
        except json.JSONDecodeError as e:
            logging.error(f"Invalid JSON in config file: {e}")
            raise
        except Exception as e:
            logging.error(f"Failed to load config: {e}")
            raise
    
    def _apply_config(self) -> None:
        """Apply loaded configuration values."""
        self.log_level = self._config_data.get('logging', {}).get('level', 'DEBUG')
        self.timeout = self._config_data.get('networking', {}).get('timeout_seconds', 30)
        self.retry_attempts = self._config_data.get('networking', {}).get('retry_attempts', 3)
        self.batch_size = self._config_data.get('modules', {}).get('processor', {}).get('batch_size', 100)
    
    def _setup_logging(self) -> None:
        """Configure agent-readable logging."""
        log_format = self._config_data.get('logging', {}).get(
            'format', 
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
        )
        logging.basicConfig(
            level=getattr(logging, self.log_level),
            format=log_format,
            handlers=[
                logging.StreamHandler(),
                logging.FileHandler('jarvis_core.log', encoding='utf-8')
            ]
        )
    
    def get(self, key: str, default: Any = None) -> Any:
        """Safe getter for nested config values."""
        keys = key.split('.')
        value = self._config_data
        for k in keys:
            if isinstance(value, dict):
                value = value.get(k, default)
            else:
                return default
        return value if value is not None else default


# =============================================================================
# ENGINE CLASS
# =============================================================================
class Engine:
    """Core processing engine with async execution and error resilience."""
    
    def __init__(self, config: Config):
        self.config = config
        self.logger = logging.getLogger(self.__class__.__name__)
        self._session = None
        self._running = False
    
    async def initialize(self) -> None:
        """Initialize engine resources."""
        try:
            self.logger.info("Initializing J.A.R.V.I.S. Core Engine...")
            self._running = True
            # Initialize networking session here if needed
            self.logger.info("Engine initialized successfully")
        except Exception as e:
            self.logger.error(f"Engine initialization failed: {e}", exc_info=True)
            raise
    
    async def shutdown(self) -> None:
        """Gracefully shutdown engine resources."""
        try:
            self.logger.info("Shutting down engine...")
            self._running = False
            if self._session:
                await self._session.close()
            self.logger.info("Engine shutdown complete")
        except Exception as e:
            self.logger.error(f"Engine shutdown failed: {e}", exc_info=True)
    
    async def process_batch(self, items: list[Any]) -> Dict[str, Any]:
        """Process a batch of items with error handling."""
        try:
            self.logger.info(f"Processing batch of {len(items)} items")
            results = {
                'success': [],
                'failed': [],
                'timestamp': datetime.now(timezone.utc).isoformat()
            }
            
            for i, item in enumerate(items):
                try:
                    result = await self._process_item(item)
                    results['success'].append(result)
                except Exception as e:
                    self.logger.error(f"Item {i} failed: {e}", exc_info=True)
                    results['failed'].append({
                        'item': item,
                        'error': str(e),
                        'timestamp': datetime.now(timezone.utc).isoformat()
                    })
            
            self.logger.info(
                f"Batch complete: {len(results['success'])} succeeded, "
                f"{len(results['failed'])} failed"
            )
            return results
            
        except Exception as e:
            self.logger.error(f"Batch processing failed: {e}", exc_info=True)
            raise
    
    async def _process_item(self, item: Any) -> Any:
        """Process individual item - override in subclasses."""
        # Placeholder for actual processing logic
        await asyncio.sleep(0.01)  # Simulate async work
        return {'processed': item, 'status': 'success'}
    
    async def execute_with_retry(self, func, *args, **kwargs) -> Any:
        """Execute function with retry logic."""
        last_exception = None
        
        for attempt in range(self.config.retry_attempts):
            try:
                return await func(*args, **kwargs)
            except Exception as e:
                last_exception = e
                self.logger.warning(
                    f"Attempt {attempt + 1}/{self.config.retry_attempts} failed: {e}"
                )
                if attempt < self.config.retry_attempts - 1:
                    await asyncio.sleep(2 ** attempt)  # Exponential backoff
        
        self.logger.error(f"All retry attempts failed: {last_exception}")
        raise last_exception


# =============================================================================
# OUTPUT CLASS
# =============================================================================
class Output:
    """Handles all output operations with formatting and persistence."""
    
    def __init__(self, config: Config, engine: Engine):
        self.config = config
        self.engine = engine
        self.logger = logging.getLogger(self.__class__.__name__)
        self.output_dir = Path('output')
        self.output_dir.mkdir(exist_ok=True)
    
    def save_results(self, results: Dict[str, Any], filename: str) -> str:
        """Save results to JSON file."""
        try:
            filepath = self.output_dir / f"{filename}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
            with open(filepath, 'w', encoding='utf-8') as f:
                json.dump(results, f, indent=2, default=str)
            self.logger.info(f"Results saved to {filepath}")
            return str(filepath)
        except Exception as e:
            self.logger.error(f"Failed to save results: {e}", exc_info=True)
            raise
    
    def format_summary(self, results: Dict[str, Any]) -> str:
        """Generate human-readable summary."""
        success_count = len(results.get('success', []))
        failed_count = len(results.get('failed', []))
        timestamp = results.get('timestamp', 'unknown')
        
        summary = f"""
=== J.A.R.V.I.S. Processing Summary ===
Timestamp: {timestamp}
Successful: {success_count}
Failed: {failed_count}
Success Rate: {(success_count / (success_count + failed_count) * 100) if (success_count + failed_count) > 0 else 0:.2f}%
========================================
"""
        return summary
    
    def log_agent_feedback(self, message: str, level: str = 'INFO') -> None:
        """Log messages specifically for agent consumption."""
        log_method = getattr(self.logger, level.lower(), self.logger.info)
        log_method(f"[AGENT_FEEDBACK] {message}")


# =============================================================================
# MAIN EXECUTION
# =============================================================================
async def main():
    """Main entry point with full lifecycle management."""
    config = None
    engine = None
    output = None
    
    try:
        # Initialize components
        config = Config()
        engine = Engine(config)
        output = Output(config, engine)
        
        await engine.initialize()
        
        # Example batch processing
        sample_items = [{'id': i, 'data': f'item_{i}'} for i in range(5)]
        results = await engine.process_batch(sample_items)
        
        # Output results
        output.save_results(results, 'batch_result')
        output.log_agent_feedback(output.format_summary(results))
        
    except Exception as e:
        logging.error(f"Critical error in main execution: {e}", exc_info=True)
        if output:
            output.log_agent_feedback(f"CRITICAL FAILURE: {e}", 'ERROR')
        raise
    
    finally:
        # Graceful shutdown
        if engine:
            await engine.shutdown()


if __name__ == '__main__':
    asyncio.run(main())
