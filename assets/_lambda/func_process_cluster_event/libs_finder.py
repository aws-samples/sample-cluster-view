try:
    from system_layer import *
except ImportError:
    pass

try:
    from assets._lambda.layer.python.system_layer import *
except ImportError:
    pass
